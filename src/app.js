/* app.js — 화면(작성 / 취합·점검 / 작성 기준). 인터넷 연결 없이 이 파일 하나로 동작한다. */
(function () {
  'use strict';
  var CFG0 = JSON.parse(document.getElementById('cfg').textContent);
  var TPL = JSON.parse(document.getElementById('tpl').textContent);
  var E = window.Engine, X = window.XlsxOut;
  var app = document.getElementById('app');
  var LS = 'ipsrec1:' + CFG0.version + ':';   // 학기(도구 판)마다 저장 칸을 따로 써서 지난 학기 자료가 섞이지 않게 한다
  var TITLE = '국제화 교육 프로젝트 생기부 문구 수합 도구';
  // 스크립트가 돌지 않는 아주 오래된 브라우저에서만 보이는 안내(build.js 의 같은 문구와 맞춘다)
  var FALLBACK = '<p style="padding:24px;font:15px sans-serif">화면이 나타나지 않으면 이 파일을 크롬, 엣지, 웨일 브라우저에서 열어 주세요.</p>';
  var OVERRIDABLE = ['owner', 'deadline', 'period', 'recBytes', 'schoolWords', 'allowEnglish'];

  // ------------------------------------------------------------ 저장소
  function load(k, d) { try { var v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function drop(k) { try { localStorage.removeItem(LS + k); } catch (e) { /* 저장소를 쓸 수 없으면 지울 것도 없다 */ } }
  function mergeCfg(base, ov) {
    var c = JSON.parse(JSON.stringify(base));
    if (ov && ov._for === base.version) OVERRIDABLE.forEach(function (k) { if (ov[k] != null) c[k] = ov[k]; });
    return c;
  }
  var CFG = mergeCfg(CFG0, load('cfg', null));
  var TEACHERS = [];
  CFG.programs.forEach(function (p) { if (TEACHERS.indexOf(p.teacher) < 0) TEACHERS.push(p.teacher); });
  function progsOf(t) { return CFG.programs.filter(function (p) { return p.teacher === t; }); }

  // ------------------------------------------------------------ 작은 도구
  function pad2(n) { n = +n; return (n < 10 ? '0' : '') + n; }
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function stamp(d) { return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()); }
  function fmtTime(iso) { var d = new Date(iso); if (isNaN(d)) return ''; return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dueDate() { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(CFG.deadline || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function fmtDue() { var d = dueDate(); return d ? (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + '일월화수목금토'.charAt(d.getDay()) + ')' : ''; }
  function dday() {
    var d = dueDate(); if (!d) return '';
    var t = new Date(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    var n = Math.round((d - t) / 86400000);
    return n > 0 ? 'D-' + n : (n === 0 ? '오늘 마감' : '마감 지남');
  }
  function escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function sidOf(e) { return (e.grade && e.cls && e.num) ? String(+e.grade) + pad2(e.cls) + pad2(e.num) : ''; }
  function lvName(f) { return f.acked ? (f.by === 'teacher' ? '교사 확인' : '확인함') : (f.level === 'error' ? '오류' : (f.level === 'warn' ? '주의' : '참고')); }

  function h(tag, a, kids) {
    var el = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function toast(msg) {
    var old = app.querySelector('.toast'); if (old) old.remove();
    var t = h('div', { class: 'toast', text: msg, role: 'status' }); app.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 3600);
  }
  function modal(title, body, footFn) {
    var bg = h('div', { class: 'modal-bg' });
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) bg.remove(); });
    bg.appendChild(h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, [h('h3', { text: title })].concat(body, [h('div', { class: 'foot' }, footFn(function () { bg.remove(); }))])));
    app.appendChild(bg);
    return bg;
  }
  function download(name, data, mime) {
    var blob = new Blob([data], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }
  function copyText(s) {
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); return ok;
    }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(s).then(function () { return true; }, function () { return fallback(); });
    return Promise.resolve(fallback());
  }
  function showMessage(title, text, hint) {
    modal(title, [hint ? h('p', { class: 'muted', text: hint }) : null, h('pre', { class: 'msg', text: text })], function (close) {
      return [h('button', { class: 'btn', text: '닫기', onclick: close }), h('button', { class: 'btn pri', text: '복사하기', onclick: function () { copyText(text).then(function (ok) { toast(ok ? '복사했습니다. 메신저에 붙여넣으세요.' : '복사하지 못했습니다. 직접 선택해 복사해 주세요.'); }); } })];
    });
  }
  function markHtml(text, findings) {
    var fs = findings.filter(function (f) { return f.start >= 0 && f.end > f.start; }).sort(function (a, b) { return a.start - b.start; });
    var out = '', pos = 0;
    fs.forEach(function (f) {
      if (f.start < pos) return;
      out += escHtml(text.slice(pos, f.start)) + '<mark class="' + (f.acked ? 'acked' : f.level) + '">' + escHtml(text.slice(f.start, f.end)) + '</mark>';
      pos = f.end;
    });
    return out + escHtml(text.slice(pos));
  }
  // 같은 종류의 지적이 한 문구에 여러 번 나오면 둘째부터는 한 줄로 줄여 보여 준다
  function renderFinds(ul, findings, opt) {
    var seen = {};
    findings.forEach(function (f) {
      var k = f.rule + '|' + (f.acked ? 'a' : f.level);
      var compact = !!seen[k] && !f.fix && !!f.match;
      seen[k] = 1;
      ul.appendChild(findItem(f, opt, compact));
    });
  }
  function findItem(f, opt, compact) {
    var acts = [];
    if (opt && opt.onFix && f.fix && f.start >= 0 && !f.acked) acts.push(h('button', { class: 'btn sm', text: f.fix.label, onclick: function (e) { e.stopPropagation(); opt.onFix(f); } }));
    if (opt && opt.onJudge && f.ackable && f.level !== 'info') {
      // 취합 화면: 교사가 넘긴 지적은 담당자가 인정하거나 되돌린다
      if (f.acked && f.by === 'teacher') {
        acts.push(h('button', { class: 'btn sm', text: '인정', title: '지도교사의 판단대로 문제없는 것으로 둡니다.', onclick: function (e) { e.stopPropagation(); opt.onJudge(f, 1); } }));
        acts.push(h('button', { class: 'btn sm ghost', text: '인정 안 함', title: '다시 오류·주의로 되돌립니다.', onclick: function (e) { e.stopPropagation(); opt.onJudge(f, 0); } }));
      } else acts.push(h('button', { class: 'btn sm ghost', text: f.acked ? '확인 취소' : '문제없음', onclick: function (e) { e.stopPropagation(); opt.onJudge(f, f.acked ? 0 : 1); } }));
    } else if (opt && opt.onAck && f.ackable && f.level !== 'info') acts.push(h('button', { class: 'btn sm ghost', text: f.acked ? '확인 취소' : '문제없음', title: '낱말이 걸렸지만 기재요령에 어긋나지 않는다고 판단할 때 누릅니다. 취합 담당자에게 전달되어 한 번 더 확인합니다.', onclick: function (e) { e.stopPropagation(); opt.onAck(f); } }));
    var li = h('li', { class: f.acked ? 'acked' : f.level }, [
      h('span', { class: 'lv', text: lvName(f) }),
      h('div', { class: 'body' }, compact
        ? [h('span', { class: 'ttl', text: f.title }), "'" + f.match + "' 도 위와 같은 이유입니다."]
        : [h('span', { class: 'ttl', text: f.title }), f.msg, h('span', { class: 'basis', text: '근거 · ' + f.basis })]),
      h('div', { class: 'acts' }, acts),
    ]);
    if (opt && opt.onPick && f.start >= 0) { li.style.cursor = 'pointer'; li.addEventListener('click', function () { opt.onPick(f); }); }
    return li;
  }

  // ------------------------------------------------------------ 상태
  var S = { tab: load('tab', 'write'), teacher: load('teacher', null), filter: 'all', open: {} };
  if (TEACHERS.indexOf(S.teacher) < 0) S.teacher = null;
  var W = null;            // 작성 중인 교사의 자료
  var comps = [];          // 화면에 올라온 학생 카드
  function emptyC() { return { subs: {}, edits: {}, excl: {}, acks: {}, merges: {} }; }
  var C = load('c', null) || emptyC();   // 취합 자료(제출본, 담당자 수정, 제외, 담당자 확인, 합친 문구)
  C.acks = C.acks || {}; C.merges = C.merges || {};
  var Cver = 0, cache = { ver: -1 };     // 취합 계산은 자료가 바뀔 때만 다시 한다
  var saveTimer = null, savedLabel = null, dockSum = null;

  function loadWriter(t) {
    var d = load('w:' + t, null) || { programs: {} };
    d.final = !!d.final;
    progsOf(t).forEach(function (p) { if (!d.programs[p.id]) d.programs[p.id] = { none: false, entries: [] }; });
    d.teacher = t; W = d;
  }
  function flushWriter() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!W) return true;
    var ok = save('w:' + W.teacher, W);
    if (savedLabel) savedLabel.textContent = ok ? '이 컴퓨터에 임시 저장됨 · ' + fmtTime(new Date().toISOString()) : '임시 저장을 할 수 없는 환경입니다. 창을 닫기 전에 제출 파일을 저장해 주세요.';
    return ok;
  }
  function saveWriterSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(flushWriter, 500); scheduleSync(); }
  function saveCollector() { Cver++; if (!save('c', C)) toast('이 컴퓨터에 취합 내용을 저장하지 못했습니다. 창을 닫으면 사라질 수 있습니다.'); }

  function headOnly(t) { var hd = E.head(CFG); t = String(t || '').trim(); return t === hd || t === hd + '에 참가하여' || t === hd + '에서'; }
  function effText(t) { return headOnly(t) ? '' : String(t || ''); }
  function allNames() { var out = []; if (!W) return out; Object.keys(W.programs).forEach(function (pid) { W.programs[pid].entries.forEach(function (e) { if (e.name) out.push(e.name); }); }); return out; }
  function idProblems(en, pd) {
    var out = [];
    if (!en.grade || !en.cls || !en.num || !String(en.name || '').trim()) { out.push('학년·반·번호·이름을 모두 입력해 주세요.'); return out; }
    if (CFG.grades.indexOf(+en.grade) < 0) out.push(en.grade + '학년은 이번 수합 대상(' + CFG.grades.join('·') + '학년)이 아닙니다.');
    if (+en.cls < 1 || +en.cls > CFG.maxClass) out.push('반은 1~' + CFG.maxClass + ' 사이입니다.');
    if (+en.num < 1 || +en.num > 45) out.push('번호를 확인해 주세요.');
    if (/[^가-힣]/.test(String(en.name).trim())) out.push('이름에 한글이 아닌 글자가 있습니다.');
    var me = sidOf(en);
    if (pd.entries.filter(function (o) { return sidOf(o) === me; }).length > 1) out.push('같은 학번이 이 프로그램에 두 번 들어 있습니다.');
    return out;
  }

  // ------------------------------------------------------------ 실시간 수합(암호화 전송)
  // 교사 쪽: 입력 → 공개 키로 암호화 → 담당자가 만든 웹 앱(구글 시트)에 저장.  담당자 쪽: 주기적으로 받아 개인 키로 풀어 취합에 반영.
  // 네트워크 호출은 사용자가 넣은 웹 앱 주소로의 fetch 뿐이며, 평문 학생 정보와 개인 키는 밖으로 나가지 않는다.
  var SY = { sendTimer: null, sending: false, again: false, teacher: null, msg: '', msgCls: '', el: null,
    pollTimer: null, polling: false, lastPoll: 0, got: 0, cerr: '', cEl: null };
  function syncCfg() { var c = load('sync', null); return (c && typeof c.url === 'string' && c.url) ? c : null; }
  function syncReady() { return !!(CFG0.sync && CFG0.sync.pub && window.Sync && syncCfg()); }
  function pollable() { return !!(CFG0.sync && CFG0.sync.room && window.Sync && syncCfg() && load('priv', null)); }
  function pollMs() { return (CFG0.sync && CFG0.sync.pollMs) || 10000; }
  function sendMs() { return (CFG0.sync && CFG0.sync.sendMs) || 5000; }
  function hhmm(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function hhmmss(d) { return hhmm(d) + ':' + pad2(d.getSeconds()); }
  function postJson(url, obj) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj) }).then(function (r) { return r.json(); });
  }
  function syncErr(e) { var m = String((e && e.message) || e); return m === 'code' ? '제출 암호가 맞지 않습니다' : (m === 'bad' ? '서버가 요청을 받지 않았습니다' : ''); }
  // 선생님께 보낼 링크: 웹에 올린 도구에서 실시간 수합 설정을 마쳤을 때만 만든다(없으면 '')
  function teacherLink() {
    var c = syncCfg();
    if (!c || !CFG0.sync || !window.Sync || !/^https?:$/.test(location.protocol)) return '';
    return location.origin + location.pathname + '#s=' + window.Sync.packLink({ u: c.url, c: c.code || '' });
  }
  function privacyLine() {
    if (syncReady()) return '입력한 내용은 암호화되어 담당자에게만 전송됩니다';
    return location.protocol === 'file:' ? '인터넷 연결 없이 이 파일만으로 동작합니다' : '입력한 내용은 이 컴퓨터에만 저장됩니다';
  }

  // 선생님이 받은 링크(#s=…)의 웹 앱 주소·제출 암호를 저장하고 주소창에서 지운다
  (function takeLink() {
    var m = /[#&]s=([A-Za-z0-9_\-]+)/.exec(location.hash || '');
    if (!m) return;
    try {
      var o = window.Sync.unpackLink(m[1]);
      if (o && typeof o.u === 'string' && /^https:\/\//.test(o.u)) save('sync', { url: o.u, code: String(o.c || '') });
    } catch (e) { /* 깨진 링크는 무시 */ }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e2) { /* 주소를 못 바꿔도 동작에는 문제없다 */ }
  })();

  // ---- 교사 쪽
  function setSyncMsg(msg, cls) { SY.msg = msg; SY.msgCls = cls || ''; if (SY.el) { SY.el.textContent = msg; SY.el.className = 'syncst ' + (cls || ''); } }
  function scheduleSync(ms) {
    if (!W || !syncReady()) return;
    SY.teacher = W.teacher;
    clearTimeout(SY.sendTimer); SY.sendTimer = setTimeout(function () { sendNow(false); }, ms == null ? sendMs() : ms);
    setSyncMsg('전송 대기', 'wait');
  }
  // 교사 t 의 지금 입력을 제출본으로 만든다(화면에 올라온 교사가 아니면 저장된 임시본으로)
  function subFor(t) {
    if (W && W.teacher === t) return buildSubmission();
    var d = load('w:' + t, null); if (!d || !d.programs) return null;
    var keep = W; W = d; W.teacher = t;
    try { return buildSubmission(); } finally { W = keep; }
  }
  async function sendNow(manual) {
    clearTimeout(SY.sendTimer); SY.sendTimer = null;
    var t = SY.teacher || (W && W.teacher);
    if (!t || !syncReady()) return;
    if (SY.sending) { SY.again = true; return; }
    SY.sending = true;
    try {
      flushWriter();
      var sub = subFor(t); if (!sub) return;
      var sc = syncCfg();
      var blob = await window.Sync.seal(sub, CFG0.sync.pub);
      var j = await postJson(sc.url, { op: 'put', room: CFG0.sync.room, who: TEACHERS.indexOf(t), at: sub.savedAt, code: sc.code || '', blob: blob });
      if (!j || !j.ok) throw new Error((j && j.err) || 'fail');
      setSyncMsg('실시간 전송 ' + hhmm(new Date()) + ' 완료', 'ok');
      if (manual) toast('담당자에게 전송했습니다.');
    } catch (e) {
      var why = syncErr(e);
      setSyncMsg('전송 실패 — 다시 시도' + (why ? ' (' + why + ')' : ''), 'bad');
      if (manual) toast('전송하지 못했습니다.' + (why ? ' ' + why + '.' : ' 인터넷 연결과 웹 앱 주소를 확인해 주세요.') + ' 입력한 내용은 그대로 남아 있습니다.');
    } finally {
      SY.sending = false;
      if (SY.again) { SY.again = false; scheduleSync(2000); }
    }
  }

  // ---- 담당자 쪽
  function stopPoll() { clearTimeout(SY.pollTimer); SY.pollTimer = null; }
  function schedulePoll(ms) { stopPoll(); SY.pollTimer = setTimeout(function () { SY.pollTimer = null; pollOnce(false); }, ms); }
  function cStatText() {
    if (!CFG0.sync) return '이 도구에는 실시간 수합 설정이 들어 있지 않습니다.';
    if (!syncCfg()) return '웹 앱 주소를 넣으면 시작됩니다.';
    if (!load('priv', null)) return '개인 키 파일을 불러오면 시작됩니다.';
    if (SY.cerr) return SY.cerr;
    if (!SY.lastPoll) return '확인하는 중…';
    return '마지막 확인 ' + hhmmss(new Date(SY.lastPoll)) + ' · 받은 제출 ' + SY.got + '건';
  }
  function setCStat() { if (SY.cEl) { SY.cEl.textContent = cStatText(); SY.cEl.className = 'syncst' + (SY.cerr ? ' bad' : ''); } }
  async function pollOnce() {
    if (SY.polling || !pollable()) { setCStat(); return; }
    SY.polling = true;
    try {
      var sc = syncCfg(), priv = load('priv', null);
      var j = await postJson(sc.url, { op: 'list', room: CFG0.sync.room, code: sc.code || '' });
      if (!j || !j.ok || !Array.isArray(j.rows)) throw new Error((j && j.err) || 'fail');
      var subs = [], i;
      for (i = 0; i < j.rows.length; i++) {
        try {
          var s = await window.Sync.open(j.rows[i].blob, priv);
          if (s && s.app === 'ips-record' && s.teacher === TEACHERS[j.rows[i].who]) subs.push(s);
        } catch (e) { /* 풀리지 않는 행(다른 키로 만든 것 등)은 건너뛴다 */ }
      }
      SY.cerr = ''; SY.lastPoll = Date.now(); SY.got = subs.length;
      if (document.querySelector('.modal-bg')) { setCStat(); return; }   // 창이 떠 있으면 다음 차례에 반영
      var changed = false, touched = false;
      subs.forEach(function (sb) {
        try { var a = acceptSub(sb); if (a.changed) changed = true; if (a.res === 'new' || a.res === 'same') touched = true; } catch (e2) { /* 형식이 맞지 않는 제출본은 건너뛴다 */ }
      });
      if (touched) saveCollector();
      if (changed && S.tab === 'collect') { var y = window.scrollY; render(); window.scrollTo(0, y); } else setCStat();
    } catch (e3) {
      var why = syncErr(e3);
      SY.cerr = '확인 실패 — ' + (why || '웹 앱 주소와 인터넷 연결을 확인해 주세요');
      setCStat();
    } finally {
      SY.polling = false;
      if (S.tab === 'collect' && pollable()) schedulePoll(pollMs());
    }
  }
  function syncCard() {
    var card = h('section', { class: 'card' }, [h('h2', { text: '실시간 수합' })]);
    if (!CFG0.sync || !window.Sync) { card.appendChild(h('p', { class: 'muted', text: cStatText() + ' 아래 제출 파일 방식으로 모아 주세요.' })); return card; }
    var sc = load('sync', null) || {};
    var fUrl = h('input', { value: sc.url || '', placeholder: 'https://script.google.com/macros/s/…/exec', 'aria-label': '웹 앱 주소' });
    var fCode = h('input', { value: sc.code || '', placeholder: '제출 암호(없으면 비워 둠)', 'aria-label': '제출 암호' });
    var keyIn = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    var hasKey = !!load('priv', null);
    function saveCfg() {
      var u = fUrl.value.trim();
      if (u && !/^https:\/\//.test(u)) { toast('웹 앱 주소는 https:// 로 시작해야 합니다.'); return false; }
      if (u) save('sync', { url: u, code: fCode.value.trim() }); else drop('sync');
      return true;
    }
    function changed() { if (saveCfg()) { SY.cerr = ''; setCStat(); if (pollable()) schedulePoll(300); } }
    fUrl.addEventListener('change', changed); fCode.addEventListener('change', changed);
    keyIn.addEventListener('change', function () {
      var f = keyIn.files[0]; keyIn.value = ''; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        (async function () {
          try {
            var jwk = JSON.parse(String(rd.result).replace(/^﻿/, ''));
            if (!jwk || jwk.kty !== 'RSA' || !jwk.d) throw new Error('개인 키 파일이 아닙니다');
            await crypto.subtle.importKey('jwk', jwk, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
            save('priv', jwk); SY.cerr = ''; SY.lastPoll = 0;
            toast('개인 키를 불러왔습니다.'); render();
          } catch (e) { toast('개인 키 파일을 읽지 못했습니다. 실시간 수합용 개인키 파일이 맞는지 확인해 주세요.'); }
        })();
      };
      rd.onerror = function () { toast('파일을 읽지 못했습니다.'); };
      rd.readAsText(f, 'utf-8');
    });
    SY.cEl = h('span', { class: 'syncst', text: cStatText() });
    card.appendChild(h('p', { class: 'muted', text: '선생님이 쓰는 문구가 암호화되어 이곳으로 자동 전송됩니다. 이 창이 열려 있는 동안 주기적으로 확인해 아래 제출 현황에 반영합니다. 암호는 이 컴퓨터에 있는 개인 키 파일로만 풀립니다.' }));
    card.appendChild(h('div', { class: 'form' }, [
      h('label', { text: '웹 앱 주소' }), fUrl,
      h('label', { text: '제출 암호(선택)' }), fCode,
      h('label', { text: '개인 키' }), h('span', { text: hasKey ? '이 컴퓨터에 불러와 있음' : '아직 불러오지 않음' }),
    ]));
    card.appendChild(h('div', { class: 'tools' }, [
      h('button', { class: 'btn', text: '개인 키 파일 불러오기', onclick: function () { keyIn.click(); } }),
      h('button', { class: 'btn', text: '선생님께 보낼 링크 복사', onclick: function () {
        if (!saveCfg()) return;
        var c = syncCfg(); if (!c) return toast('먼저 웹 앱 주소를 입력해 주세요.');
        var link = (location.protocol === 'file:' ? 'file://' : location.origin) + location.pathname + '#s=' + window.Sync.packLink({ u: c.url, c: c.code || '' });
        copyText(link).then(function (ok) { toast(ok ? '링크를 복사했습니다. 메신저로 선생님들께 보내세요.' : '복사하지 못했습니다.'); });
      } }),
      h('button', { class: 'btn', text: '지금 확인', disabled: !pollable(), onclick: function () { SY.cerr = ''; pollOnce(); } }),
      h('button', { class: 'btn ghost danger', text: '개인 키 지우기', disabled: !hasKey, onclick: function () { if (confirm('이 컴퓨터에 불러온 개인 키를 지울까요? 실시간 수합이 멈추며, 키 파일이 있어야 다시 시작할 수 있습니다.')) { drop('priv'); SY.lastPoll = 0; render(); } } }),
      keyIn,
    ]));
    card.appendChild(h('div', { class: 'sp' }));
    card.appendChild(SY.cEl);
    return card;
  }

  // ------------------------------------------------------------ 화면: 공통 틀
  function render() {
    flushWriter(); stopPoll();
    comps = []; savedLabel = null; dockSum = null; SY.el = null; SY.cEl = null;
    app.innerHTML = '';
    var due = fmtDue();
    app.appendChild(h('header', { class: 'top' }, [h('div', { class: 'wrap' }, [
      h('div', null, [h('h1', { text: CFG.projectName + ' · ' + CFG.area + ' 문구 수합' }), h('div', { class: 'sub', text: CFG.dept + ' · 1·2학년 · 2학기 · ' + privacyLine() })]),
      due ? h('div', { class: 'due', text: '마감 ' + due + ' · ' + dday() }) : null,
    ])]));
    var tabs = [['write', '① 문구 작성 (지도교사)'], ['collect', '② 취합·점검 (담당자)'], ['guide', '작성 기준']];
    app.appendChild(h('nav', { class: 'tabs' }, [h('div', { class: 'wrap' }, tabs.map(function (t) {
      return h('button', { class: S.tab === t[0] ? 'on' : '', text: t[1], onclick: function () { S.tab = t[0]; save('tab', S.tab); render(); window.scrollTo(0, 0); } });
    }))]));
    var main = h('main', { class: 'wrap' });
    main.appendChild(S.tab === 'write' ? viewWrite() : (S.tab === 'collect' ? viewCollect() : viewGuide()));
    app.appendChild(main);
    if (S.tab === 'write' && S.teacher) app.appendChild(dock());
    requestAnimationFrame(refreshAll);
    if (S.tab === 'collect' && pollable()) schedulePoll(Math.max(300, pollMs() - (Date.now() - SY.lastPoll)));
  }

  // ------------------------------------------------------------ 화면: 작성
  function viewWrite() {
    var root = h('div');
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '1. 선생님 성함을 눌러 주세요' }),
      h('p', { class: 'muted', text: '성함을 누르면 운영계획서에 적힌 담당 프로그램이 나타납니다. 입력하는 내용은 ' + (syncReady() ? '이 컴퓨터에 임시 저장되고, 암호화되어 담당자에게 자동으로 전송됩니다(하단 표시 참고).' : '이 컴퓨터에만 임시 저장되고 밖으로 전송되지 않습니다.') }),
      h('div', { class: 'chips' }, TEACHERS.map(function (t) {
        return h('button', { class: 'chip' + (S.teacher === t ? ' on' : ''), onclick: function () { S.teacher = t; save('teacher', t); render(); } },
          [t, h('small', { text: progsOf(t).map(function (p) { return p.title; }).join(' · ') })]);
      })),
    ]));
    if (!S.teacher) return root;
    loadWriter(S.teacher);
    var cols = h('div', { class: 'cols' }), mainCol = h('div');
    mainCol.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '2. 참여 학생과 문구를 입력해 주세요' }),
      h('p', { class: 'muted', text: S.teacher + ' 선생님께서 지도하신 프로그램입니다. 문구를 쓰는 동안 기재요령에 어긋나는 표현이 바로 표시됩니다. 표시된 줄을 누르면 해당 위치가 선택됩니다.' }),
      h('div', { class: 'note', text: '문구는 "' + E.head(CFG) + '에 참가하여 …함." 형식으로 시작합니다. 학생을 추가하면 머리말이 자동으로 들어갑니다.' }),
      h('div', { class: 'tools' }, [h('button', { class: 'btn sm ghost danger', text: '이 컴퓨터에 저장된 내 입력 지우기', onclick: function () {
        if (confirm('제출 파일을 이미 보냈거나 더 쓰지 않을 때만 지우세요. 이 컴퓨터에 저장된 ' + S.teacher + ' 선생님의 입력을 지울까요?')) { clearTimeout(saveTimer); saveTimer = null; drop('w:' + S.teacher); W = null; render(); }
      } })]),
    ]));
    progsOf(S.teacher).forEach(function (p) { mainCol.appendChild(programCard(p)); });
    cols.appendChild(mainCol);
    cols.appendChild(h('aside', null, [sideGuide()]));
    root.appendChild(cols);
    return root;
  }

  function sideGuide() {
    return h('div', { class: 'card' }, [
      h('h3', { text: '한눈에 보는 작성 기준' }),
      h('ul', null, [
        h('li', { text: '직접 관찰하신 학생의 역할·태도·변화를 씁니다. 활동 내용만 나열하지 않습니다.' }),
        h('li', { text: '기관·단체·언론사·기업·서비스·대학·강사 이름은 쓰지 않습니다. 일반 명칭으로 바꿉니다.' }),
        h('li', { text: "학교를 알 수 있는 말, '대회'·수상, 해외에서 한 활동은 쓰지 않습니다." }),
        h('li', { text: '영문은 부득이한 경우에만 씁니다. AI, PPT, SNS 같은 일반화된 낱말, 책 제목·저자, 단위는 쓸 수 있습니다.' }),
        h('li', { text: '「」 『』 ～ < > * [ ] : 같은 기호와 줄바꿈을 넣지 않습니다.' }),
        h('li', { text: '날짜는 (2026.11.05.-2026.11.07.) 형식, 문장은 ~함. ~보임. 으로 끝냅니다.' }),
        h('li', { text: '분량은 학생당 ' + Math.floor(CFG.recBytes / 3) + '자 안팎입니다. ' + CFG.area + ' 특기사항은 학년 전체가 ' + Math.floor(CFG.limitBytes / 3) + '자입니다.' }),
        h('li', { text: '학생이 써 온 글이나 인공지능이 만든 글을 그대로 넣으면 안 됩니다.' }),
      ]),
      h('div', { class: 'sp' }),
      h('button', { class: 'btn sm', text: '근거와 예시 자세히 보기', onclick: function () { S.tab = 'guide'; save('tab', S.tab); render(); window.scrollTo(0, 0); } }),
    ]);
  }

  function programCard(p) {
    var pd = W.programs[p.id];
    var list = h('div'), tools = h('div', { class: 'tools' }), body = h('div');
    var my = [];
    function renumber() { my.forEach(function (c, i) { c.setNo(i + 1); }); }
    function mount(en, focus) {
      var c = entryComp(p, pd, en, function () {
        pd.entries.splice(pd.entries.indexOf(en), 1); my.splice(my.indexOf(c), 1); comps.splice(comps.indexOf(c), 1); c.el.remove();
        renumber(); saveWriterSoon(); refreshAllSoon();
      });
      my.push(c); comps.push(c); list.appendChild(c.el); renumber();
      c.refresh(); updateDock();
      requestAnimationFrame(function () { c.grow(); if (focus) c.focus(); });
    }
    function add(data, focus) {
      var en = { id: uid(), grade: '', cls: '', num: '', name: '', text: E.head(CFG) + '에 참가하여 ', acks: {} };
      Object.keys(data || {}).forEach(function (k) { en[k] = data[k]; });
      pd.entries.push(en); mount(en, focus);
    }
    pd.entries.forEach(function (en) { mount(en, false); });
    tools.appendChild(h('button', { class: 'btn pri', text: '+ 학생 추가', onclick: function () { add(null, true); saveWriterSoon(); refreshAllSoon(); } }));
    tools.appendChild(h('button', { class: 'btn', text: '엑셀에서 붙여넣기', onclick: function () { pasteDialog(function (rows) { rows.forEach(function (r) { add(r, false); }); saveWriterSoon(); refreshAllSoon(); toast(rows.length + '명을 추가했습니다.'); }); } }));
    tools.appendChild(h('button', { class: 'btn', text: '기계적 오류 한꺼번에 고치기', title: '기호, 날짜 형식, 띄어쓰기, 마침표처럼 뜻이 바뀌지 않는 것만 고칩니다.', onclick: function () {
      var n = 0; my.forEach(function (c) { n += c.autoFix(); });
      saveWriterSoon(); refreshAllSoon(); toast(n ? n + '곳을 고쳤습니다.' : '고칠 곳이 없습니다.');
    } }));
    body.appendChild(list); body.appendChild(tools);
    var none = h('input', { type: 'checkbox', checked: pd.none, onchange: function () { pd.none = none.checked; body.style.display = pd.none ? 'none' : ''; saveWriterSoon(); refreshAllSoon(); } });
    body.style.display = pd.none ? 'none' : '';
    var hint = h('details', { class: 'hint' }, [h('summary', { text: '운영계획서에 적힌 활동 내용 보기 (작성 참고용)' })].concat(
      p.sections.map(function (s) { return h('div', null, [h('h4', { text: s.title }), h('ul', null, s.items.map(function (it) { return h('li', { text: it }); }))]); }),
      [h('p', { class: 'muted', text: '계획서의 문장을 옮겨 적지 말고, 실제로 지도하며 관찰하신 내용으로 써 주세요.' })]));
    return h('section', { class: 'card' }, [
      h('div', { class: 'prog-head' }, [h('h3', { text: p.title }), h('span', { class: 'tag', text: '운영계획서 ' + p.no + '번 · 지도교사 ' + p.teacher })]),
      hint,
      h('label', { class: 'check' }, [none, '이 프로그램은 2학기에 기재할 1·2학년 학생이 없습니다']),
      body,
    ]);
  }

  function entryComp(p, pd, en, onRemove) {
    var res = null, idp = [];
    var ta = h('textarea', { rows: '4', spellcheck: 'false', 'aria-label': '나이스 입력 내용', placeholder: E.head(CFG) + '에 참가하여 …함.' });
    ta.value = en.text || '';
    var bd = h('div', { class: 'bd', 'aria-hidden': 'true' });
    var bar = h('i'), rec = h('b', { title: '권장 분량' }), cnt = h('span', { class: 'cnt' });
    var finds = h('ul', { class: 'finds' }), okBox = h('div');
    var idwarn = h('span', { class: 'idwarn' }), badge = h('span', { class: 'badge gray' }), no = h('span', { class: 'no' });
    var gradeSel = h('select', { 'aria-label': '학년' }, [h('option', { value: '', text: '학년' })].concat([1, 2, 3].map(function (g) { return h('option', { value: String(g), text: g + '학년' }); })));
    gradeSel.value = en.grade ? String(en.grade) : '';
    var clsIn = h('input', { class: 'n', inputmode: 'numeric', maxlength: '2', placeholder: '반', 'aria-label': '반', value: en.cls || '' });
    var numIn = h('input', { class: 'n', inputmode: 'numeric', maxlength: '2', placeholder: '번호', 'aria-label': '번호', value: en.num || '' });
    var nameIn = h('input', { class: 'name', maxlength: '12', placeholder: '이름', 'aria-label': '이름', value: en.name || '' });
    function num(v) { v = String(v).replace(/[^0-9]/g, ''); return v ? +v : ''; }
    gradeSel.addEventListener('change', function () { en.grade = num(gradeSel.value); changedId(); });
    clsIn.addEventListener('input', function () { en.cls = num(clsIn.value); changedId(); });
    numIn.addEventListener('input', function () { en.num = num(numIn.value); changedId(); });
    nameIn.addEventListener('input', function () { en.name = nameIn.value.trim(); changedId(); });
    ta.addEventListener('input', function () { en.text = ta.value; grow(); refresh(); updateDock(); saveWriterSoon(); });
    function changedId() { saveWriterSoon(); refreshAllSoon(); }
    function grow() { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }
    function setText(t) { en.text = t; ta.value = t; grow(); refresh(); updateDock(); saveWriterSoon(); }
    function refresh() {
      var text = en.text || '';
      res = E.check(effText(text), { cfg: CFG, selfName: en.name, otherNames: allNames(), teacherNames: TEACHERS, acks: en.acks || {} });
      var shown = headOnly(text) ? [] : res.findings;
      bd.innerHTML = markHtml(text, shown) + '\n';
      var pct = Math.min(100, res.bytes / CFG.limitBytes * 100);
      bar.style.width = pct + '%'; bar.className = res.bytes > CFG.limitBytes ? 'error' : (res.bytes > CFG.recBytes ? 'warn' : '');
      rec.style.left = Math.min(100, CFG.recBytes / CFG.limitBytes * 100) + '%';
      cnt.textContent = res.chars + '자 · ' + res.bytes + ' / ' + CFG.limitBytes + ' byte';
      finds.innerHTML = '';
      renderFinds(finds, res.findings, {
        onFix: function (x) { setText(E.applyFix(effText(en.text), x)); },
        onAck: function (x) { en.acks = en.acks || {}; if (en.acks[x.key]) delete en.acks[x.key]; else en.acks[x.key] = 1; refresh(); updateDock(); saveWriterSoon(); },
        onPick: function (x) { if (!headOnly(en.text)) { ta.focus(); ta.setSelectionRange(x.start, x.end); } },
      });
      idp = idProblems(en, pd);
      idwarn.textContent = idp.join(' ');
      var c = res.counts;
      badge.className = 'badge ' + (c.error ? 'error' : (c.warn ? 'warn' : 'ok'));
      badge.textContent = c.error ? '오류 ' + c.error : (c.warn ? '주의 ' + c.warn : '통과');
      okBox.innerHTML = '';
      if (!c.error && !c.warn && !idp.length) okBox.appendChild(h('span', { class: 'allok', text: '기재요령 점검을 통과했습니다.' + (c.info ? ' (참고 ' + c.info + '건)' : '') }));
      el.className = 'entry' + ((c.error || idp.length) ? ' has-error' : (!c.warn ? ' ok' : ''));
    }
    var el = h('div', { class: 'entry' }, [
      h('div', { class: 'idrow' }, [no, gradeSel, clsIn, h('span', { class: 'unit', text: '반' }), numIn, h('span', { class: 'unit', text: '번' }), nameIn, idwarn, badge,
        h('button', { class: 'btn sm ghost danger', text: '삭제', onclick: function () { if (!effText(en.text).trim() || confirm((en.name || '이 학생') + ' 문구를 삭제할까요?')) onRemove(); } })]),
      h('div', { class: 'ta-wrap' }, [bd, ta]),
      h('div', { class: 'meter' }, [h('div', { class: 'bar' }, [bar, rec]), cnt]),
      finds, okBox,
    ]);
    return {
      el: el, grow: grow, refresh: refresh, focus: function () { (en.grade ? ta : gradeSel).focus(); },
      setNo: function (n) { no.textContent = n + '.'; },
      autoFix: function () { if (headOnly(en.text) || !String(en.text || '').trim()) return 0; var r = E.autoFixAll(en.text, { cfg: CFG, selfName: en.name, otherNames: allNames(), teacherNames: TEACHERS, acks: en.acks || {} }); if (r.text !== en.text) setText(r.text); return r.applied; },
      state: function () { return { res: res, idp: idp, none: pd.none, empty: !effText(en.text).trim() }; },
    };
  }

  var refreshTimer = null;
  function refreshAll() { comps.forEach(function (c) { c.grow(); c.refresh(); }); updateDock(); }
  function refreshAllSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refreshAll, 250); }

  function writerSummary() {
    var s = { students: 0, error: 0, warn: 0, info: 0, idErr: 0, empty: 0 };
    comps.forEach(function (c) { var st = c.state(); if (st.none || !st.res) return; s.students++; s.error += st.res.counts.error; s.warn += st.res.counts.warn; s.info += st.res.counts.info; if (st.idp.length) s.idErr++; if (st.empty) s.empty++; });
    return s;
  }
  function updateDock() {
    if (!dockSum) return;
    var s = writerSummary();
    dockSum.innerHTML = '';
    dockSum.appendChild(h('span', { class: 'badge gray', text: '학생 ' + s.students + '명' }));
    dockSum.appendChild(h('span', { class: 'badge ' + (s.error ? 'error' : 'ok'), text: '오류 ' + s.error }));
    dockSum.appendChild(h('span', { class: 'badge ' + (s.warn ? 'warn' : 'ok'), text: '주의 ' + s.warn }));
    if (s.idErr) dockSum.appendChild(h('span', { class: 'badge error', text: '학번·이름 확인 ' + s.idErr }));
  }
  function dock() {
    dockSum = h('div', { class: 'sum' });
    savedLabel = h('span', { class: 'saved', text: '입력 내용은 이 컴퓨터에 자동으로 임시 저장됩니다.' });
    var syncBits = null;
    if (syncReady()) {
      SY.el = h('span', { class: 'syncst', text: SY.msg || '실시간 전송 준비됨' });
      if (SY.msgCls) SY.el.className = 'syncst ' + SY.msgCls;
      var fin = h('input', { type: 'checkbox', checked: !!W.final });
      fin.addEventListener('change', function () { W.final = fin.checked; saveWriterSoon(); scheduleSync(300); });
      syncBits = [SY.el, h('button', { class: 'btn sm', text: '지금 전송', onclick: function () { SY.teacher = W.teacher; sendNow(true); } }), h('label', { class: 'fin' }, [fin, ' 작성을 마쳤습니다'])];
    }
    return h('div', { class: 'dock' }, [h('div', { class: 'wrap' }, [
      dockSum, savedLabel].concat(syncBits || [], [h('span', { class: 'grow' }),
      h('button', { class: 'btn', text: '엑셀로 저장(보관용)', onclick: saveOwnXlsx }),
      h('button', { class: 'btn pri', text: '제출 파일 저장', onclick: saveSubmission }),
    ]))]);
  }

  function buildSubmission() {
    return {
      app: 'ips-record', v: 1, cfgVersion: CFG.version, project: CFG.projectName, period: CFG.period, teacher: W.teacher, savedAt: new Date().toISOString(), final: !!W.final,
      programs: progsOf(W.teacher).map(function (p) {
        var pd = W.programs[p.id] || { none: false, entries: [] };
        return { id: p.id, title: p.title, none: !!pd.none, entries: pd.none ? [] : pd.entries.map(function (en) {
          var chk = E.check(effText(en.text), { cfg: CFG, selfName: en.name, otherNames: allNames(), teacherNames: TEACHERS, acks: en.acks || {} });
          var live = {}; chk.findings.forEach(function (f) { if (f.acked) live[f.key] = 1; });
          return { grade: +en.grade || '', cls: +en.cls || '', num: +en.num || '', name: String(en.name || '').trim(), text: effText(en.text).trim(), acks: Object.keys(live) };
        }) };
      }),
    };
  }
  function saveSubmission() {
    flushWriter(); refreshAll();
    var s = writerSummary(), sub = buildSubmission();
    sub.final = true;   // 파일로 저장해 보내는 제출본은 완성본
    var emptyProg = sub.programs.filter(function (p) { return !p.none && !p.entries.length; });
    var problems = [];
    if (emptyProg.length) problems.push('학생이 한 명도 없는 프로그램이 있습니다: ' + emptyProg.map(function (p) { return p.title; }).join(', ') + '. 기재할 학생이 없으면 "학생이 없습니다"에 표시해 주세요.');
    if (s.idErr) problems.push('학년·반·번호·이름을 확인해야 하는 학생이 ' + s.idErr + '명 있습니다.');
    if (s.empty) problems.push('문구가 비어 있는 학생이 ' + s.empty + '명 있습니다.');
    if (s.error) problems.push('고쳐야 할 오류가 ' + s.error + '건 남아 있습니다.');
    if (s.warn) problems.push('확인이 필요한 주의가 ' + s.warn + '건 남아 있습니다. 문제가 없으면 "문제없음"을 눌러 두면 취합 담당자가 다시 묻지 않습니다.');
    function go() {
      download('국제화프로젝트_생기부제출_' + W.teacher + '_' + stamp(new Date()) + '.json', JSON.stringify(sub, null, 1), 'application/json');
      toast('제출 파일을 저장했습니다. 내려받은 파일을 ' + CFG.owner + ' 선생님께 메신저로 보내 주세요.');
    }
    if (!problems.length) return go();
    modal('저장하기 전에 확인해 주세요', [h('ul', null, problems.map(function (t) { return h('li', { text: t }); })), h('p', { class: 'muted', text: '그대로 저장해 보내도 취합 단계에서 같은 항목이 다시 표시됩니다.' })], function (close) {
      return [h('button', { class: 'btn pri', text: '돌아가서 고치기', onclick: close }), h('button', { class: 'btn', text: '그대로 저장', onclick: function () { close(); go(); } })];
    });
  }
  function saveOwnXlsx() {
    flushWriter();
    var rows = [];
    progsOf(W.teacher).forEach(function (p) { var pd = W.programs[p.id]; if (pd.none) return; pd.entries.forEach(function (en) { rows.push({ grade: +en.grade || '', cls: +en.cls || '', num: +en.num || '', name: en.name || '', text: effText(en.text).trim() }); }); });
    if (!rows.length) return toast('저장할 학생이 없습니다.');
    rows.sort(function (a, b) { return (a.grade - b.grade) || (a.cls - b.cls) || (a.num - b.num); });
    var bytes = X.buildXlsx(TPL, { owner: W.teacher, period: CFG.period, count: rows.length + '명', note: '지도교사 보관용 사본' }, rows);
    download('국제화프로젝트_문구_' + W.teacher + '_보관용.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast('보관용 엑셀을 저장했습니다. 제출은 [제출 파일 저장]으로 해 주세요.');
  }

  // 엑셀에서 복사한 칸(탭 구분)을 읽는다
  function parseTsv(s) {
    var rows = [], row = [], cell = '', q = false;
    s = s.replace(/\r\n?/g, '\n');
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (q) { if (ch === '"') { if (s.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === '') q = true;
      else if (ch === '\t') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
  }
  function rowsToEntries(rows) {
    var out = [], skipped = 0, isNum = function (v) { return /^\d+$/.test(v || ''); };
    rows = rows.map(function (r) { return r.map(function (c) { return c.trim(); }); });
    var hi = -1, col = null;
    for (var i = 0; i < rows.length && hi < 0; i++) {
      var m = {}, hit = 0;   // 머리글 낱말이 둘 이상 있는 행만 머리글로 본다(문구에 '내용' 같은 말이 들어 있을 수 있다)
      rows[i].forEach(function (c, j) {
        var k = c.replace(/\s+/g, '');
        var f = k === '학년' ? 'grade' : (k === '반' ? 'cls' : (k === '번호' ? 'num' : ((k === '이름' || k === '성명') ? 'name' : (k === '학번' ? 'sid' : ((k === '문구' || k === '내용' || k === '특기사항') ? 'text' : '')))));
        if (f && m[f] == null) { m[f] = j; hit++; }
      });
      if (hit >= 2) { hi = i; col = m; }
    }
    rows.forEach(function (r, ri) {
      if (ri === hi) { skipped++; return; }
      var e = null;
      if (col) {
        var g = function (f) { return col[f] == null ? '' : (r[col[f]] || ''); };
        if (col.sid != null && /^\d{5}$/.test(g('sid'))) e = { grade: +g('sid').charAt(0), cls: +g('sid').slice(1, 3), num: +g('sid').slice(3), name: g('name'), text: g('text') };
        else if (isNum(g('grade')) && isNum(g('cls')) && isNum(g('num'))) e = { grade: +g('grade'), cls: +g('cls'), num: +g('num'), name: g('name'), text: g('text') };
      }
      if (e) { /* 머리글로 읽음 */ }
      else if (/^\d{5}$/.test(r[0])) e = { grade: +r[0].charAt(0), cls: +r[0].slice(1, 3), num: +r[0].slice(3), name: r[1] || '', text: r[2] || '' };
      else if (isNum(r[0]) && isNum(r[1]) && isNum(r[2]) && isNum(r[3]) && r[4] && !isNum(r[4])) e = { grade: +r[1], cls: +r[2], num: +r[3], name: r[4], text: r[5] || '' };
      else if (isNum(r[0]) && isNum(r[1]) && isNum(r[2])) e = { grade: +r[0], cls: +r[1], num: +r[2], name: r[3] || '', text: r[4] || '' };
      if (!e || !e.name || isNum(e.name)) { skipped++; return; }
      out.push(e);
    });
    out.forEach(function (e) { if (!e.text) e.text = E.head(CFG) + '에 참가하여 '; });
    return { entries: out, skipped: skipped };
  }
  function pasteDialog(onDone) {
    var ta = h('textarea', { placeholder: '엑셀에서 칸을 선택해 복사한 뒤 여기에 붙여넣으세요.\n\n형식 1)  학년 | 반 | 번호 | 이름 | 문구\n형식 2)  학번(5자리) | 이름 | 문구\n\n문구 칸은 비워 두어도 됩니다.' });
    var info = h('p', { class: 'muted', text: '붙여넣으면 읽은 학생 수가 표시됩니다.' });
    var parsed = { entries: [], skipped: 0 };
    var prev = h('div', { class: 'paste-prev' });
    ta.addEventListener('input', function () {
      parsed = rowsToEntries(parseTsv(ta.value)); info.textContent = '학생 ' + parsed.entries.length + '명을 읽었습니다.' + (parsed.skipped ? ' (머리글 등 ' + parsed.skipped + '줄은 건너뜀)' : '');
      prev.innerHTML = '';
      if (!parsed.entries.length) return;
      prev.appendChild(h('p', { class: 'muted', text: '읽은 결과(앞 5명)입니다. 열이 맞는지 확인해 주세요.' }));
      prev.appendChild(h('table', { class: 'grid' }, [h('thead', null, [h('tr', null, ['학년', '반', '번호', '이름', '문구'].map(function (t) { return h('th', { text: t }); }))]),
        h('tbody', null, parsed.entries.slice(0, 5).map(function (e) { var t = String(e.text || ''); return h('tr', null, [h('td', { text: String(e.grade) }), h('td', { text: String(e.cls) }), h('td', { text: String(e.num) }), h('td', { text: e.name }), h('td', { text: t.length > 25 ? t.slice(0, 25) + '…' : t })]); }))]));
    });
    modal('엑셀에서 붙여넣기', [ta, info, prev], function (close) {
      return [h('button', { class: 'btn', text: '취소', onclick: close }), h('button', { class: 'btn pri', text: '추가', onclick: function () { if (!parsed.entries.length) return toast('읽을 수 있는 학생이 없습니다. 형식을 확인해 주세요.'); close(); onDone(parsed.entries); } })];
    });
    setTimeout(function () { ta.focus(); }, 30);
  }

  // ------------------------------------------------------------ 화면: 취합·점검
  function collectRows() {
    var rows = [];
    CFG.programs.forEach(function (p) {
      var sub = C.subs[p.teacher]; if (!sub) return;
      var sp = (sub.programs || []).filter(function (x) { return x.id === p.id; })[0];
      if (!sp || sp.none) return;
      (sp.entries || []).forEach(function (en, i) {
        var key = p.id + '|' + en.grade + '-' + en.cls + '-' + en.num + '|' + en.name + '|' + i;
        // 지도교사가 '문제없음'으로 둔 것에 담당자의 판단(1 = 문제없음, 0 = 인정하지 않음)을 덮어쓴다
        var acks = {}; (en.acks || []).forEach(function (k) { acks[k] = 1; });
        var ov = C.acks[key] || {};
        Object.keys(ov).forEach(function (k) { if (ov[k]) acks[k] = 1; else delete acks[k]; });
        var edited = C.edits[key] != null && C.edits[key] !== en.text;
        rows.push({ key: key, p: p, teacher: p.teacher, grade: +en.grade || 0, cls: +en.cls || 0, num: +en.num || 0, name: en.name || '', orig: en.text || '', text: edited ? C.edits[key] : (en.text || ''), edited: edited, acks: acks, ov: ov, excl: !!C.excl[key] });
      });
    });
    var names = rows.map(function (r) { return r.name; });
    rows.forEach(function (r) {
      r.sid = sidOf(r);
      r.res = E.check(r.text, { cfg: CFG, selfName: r.name, otherNames: names, teacherNames: TEACHERS, acks: r.acks });
      r.pending = 0;
      r.res.findings.forEach(function (f) { if (f.acked) { f.by = (r.ov[f.key] === 1) ? 'owner' : 'teacher'; if (f.level === 'error' && f.by === 'teacher') r.pending++; } });
      r.idBad = !r.sid || !r.name || CFG.grades.indexOf(r.grade) < 0;
    });
    rows.sort(function (a, b) { return (a.grade - b.grade) || (a.cls - b.cls) || (a.num - b.num) || (a.p.no - b.p.no); });
    return rows;
  }
  function crossChecks(rows) {
    var act = rows.filter(function (r) { return !r.excl; });
    var bySid = {};
    act.forEach(function (r) { if (r.sid) (bySid[r.sid] = bySid[r.sid] || []).push(r); });
    var dups = [], conflicts = [];
    Object.keys(bySid).forEach(function (k) {
      var g = bySid[k]; if (g.length < 2) return;
      var uniq = {}; g.forEach(function (r) { uniq[r.name] = 1; });
      if (Object.keys(uniq).length > 1) conflicts.push(g); else dups.push(g);
    });
    var sims = [];
    for (var i = 0; i < act.length; i++) for (var j = i + 1; j < act.length; j++) {
      if (act[i].sid === act[j].sid || !act[i].text || !act[j].text) continue;
      var s = E.similarity(act[i].text, act[j].text, CFG);
      if (s >= CFG.simThreshold) sims.push({ a: act[i], b: act[j], s: s });
    }
    sims.sort(function (x, y) { return y.s - x.s; });
    var simKeys = {}; sims.forEach(function (x) { simKeys[x.a.key] = 1; simKeys[x.b.key] = 1; });
    var dupKeys = {}; dups.concat(conflicts).forEach(function (g) { g.forEach(function (r) { dupKeys[r.key] = 1; }); });
    return { dups: dups, conflicts: conflicts, sims: sims, simKeys: simKeys, dupKeys: dupKeys };
  }
  // 새 제출본이 들어오면 그 선생님 문구에 해 둔 담당자 수정·제외·확인 표시는 옛 문구 기준이므로 지운다
  function clearOverrides(teacher) {
    var pids = progsOf(teacher).map(function (p) { return p.id + '|'; }), n = 0, u = 0;
    Object.keys(C.merges).forEach(function (first) {
      var m = C.merges[first];
      if (!m || (m.teachers || []).indexOf(teacher) < 0) return;
      delete C.edits[first]; delete C.acks[first];
      (m.keys || []).forEach(function (k) { delete C.excl[k]; });
      delete C.merges[first]; u++;
    });
    ['edits', 'excl', 'acks'].forEach(function (k) {
      Object.keys(C[k]).forEach(function (key) { if (pids.some(function (p) { return key.indexOf(p) === 0; })) { delete C[k][key]; n++; } });
    });
    return { cleared: n, unmerged: u };
  }
  // 담당자 본인이 이 컴퓨터의 [문구 작성] 탭에서 쓴 내용을 파일로 저장하지 않고 바로 취합에 넣는다
  function importLocal() {
    flushWriter();
    var got = [];
    // 담당자 본인 것만 가져온다(다른 선생님이 보낸 제출본을 이 컴퓨터의 임시 저장본으로 덮어쓰지 않도록)
    TEACHERS.filter(function (t) { return t === CFG.owner; }).forEach(function (t) {
      var d = load('w:' + t, null); if (!d || !d.programs) return;
      var has = progsOf(t).some(function (p) { var pd = d.programs[p.id]; return pd && (pd.none || (pd.entries && pd.entries.length)); });
      if (!has) return;
      var keep = W; W = d; W.teacher = t; var sub = buildSubmission(); W = keep;
      if (C.subs[t]) clearOverrides(t);
      C.subs[t] = sub; got.push(t);
    });
    saveCollector(); render();
    toast(got.length ? got.join(', ') + ' 선생님이 이 컴퓨터에서 작성한 문구를 가져왔습니다.' : '이 컴퓨터의 [문구 작성] 탭에 작성된 문구가 없습니다.');
  }
  // 제출본 한 건을 취합 자료에 넣는다(파일·실시간 수합 공통). 더 최근 savedAt 만 반영한다.
  // 문구가 그대로이고 '작성 완료' 표시만 바뀐 제출본은 담당자 수정을 지우지 않는다.
  function acceptSub(sub) {
    if (!sub || sub.app !== 'ips-record' || !sub.teacher || !Array.isArray(sub.programs)) throw new Error('형식 아님');
    if (TEACHERS.indexOf(sub.teacher) < 0) throw new Error('명단에 없는 교사');
    var r = { res: 'new', changed: true, cleared: 0, unmerged: 0 }, prev = C.subs[sub.teacher];
    if (prev) {
      var a = String(prev.savedAt), b = String(sub.savedAt);
      if (a === b) { r.res = 'dup'; r.changed = false; return r; }
      if (a > b) { r.res = 'old'; r.changed = false; return r; }
      if (JSON.stringify(prev.programs) === JSON.stringify(sub.programs)) { r.res = 'same'; r.changed = prev.final !== sub.final; C.subs[sub.teacher] = sub; return r; }
      var co = clearOverrides(sub.teacher); r.cleared = co.cleared; r.unmerged = co.unmerged;
    }
    C.subs[sub.teacher] = sub;
    return r;
  }
  function importFiles(fileList) {
    var files = Array.prototype.slice.call(fileList), done = 0, okN = 0, bad = [], reset = 0, unm = 0;
    if (!files.length) return;
    files.forEach(function (f) {
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var sub = JSON.parse(String(rd.result).replace(/^﻿/, ''));
          var ar = acceptSub(sub);
          if (ar.res === 'dup') bad.push(f.name + ' (이미 넣은 파일)');
          else if (ar.res === 'old') bad.push(f.name + ' (이미 더 최근 제출본이 있어 건너뜀)');
          else { okN++; reset += ar.cleared; unm += ar.unmerged; }
        } catch (e) { bad.push(f.name + ' (제출 파일이 아님)'); }
        finish();
      };
      rd.onerror = function () { bad.push(f.name + ' (읽기 실패)'); finish(); };
      rd.readAsText(f, 'utf-8');
    });
    function finish() {
      if (++done < files.length) return;
      saveCollector(); render();
      toast(okN + '개 제출 파일을 반영했습니다.' + (reset ? ' 다시 제출한 선생님의 문구에 해 둔 담당자 수정 ' + reset + '건은 새 제출본 기준으로 지웠습니다.' : '') + (unm ? ' 합쳐 둔 문구 ' + unm + '건은 풀었으니 다시 합쳐 주세요.' : '') + (bad.length ? ' 제외: ' + bad.join(', ') : ''));
    }
  }

  function viewCollect() {
    var root = h('div');
    var rows = collectRows(), xc = crossChecks(rows), act = rows.filter(function (r) { return !r.excl; });
    var submitted = TEACHERS.filter(function (t) { return C.subs[t]; });
    var missing = TEACHERS.filter(function (t) { return !C.subs[t]; });
    var tot = { error: 0, warn: 0, acked: 0, pending: 0 };
    act.forEach(function (r) { tot.pending += r.pending; tot.error += r.res.counts.error + (r.idBad ? 1 : 0); tot.warn += r.res.counts.warn; tot.acked += r.res.counts.acked; });
    var uniqStudents = {}; act.forEach(function (r) { if (r.sid) uniqStudents[r.sid] = 1; });
    var nStudents = Object.keys(uniqStudents).length;

    // 1) 제출 파일 받기
    var fileIn = h('input', { type: 'file', multiple: true, accept: '.json,application/json', style: 'display:none', onchange: function () { importFiles(fileIn.files); fileIn.value = ''; } });
    var dropEl = h('div', { class: 'drop' }, [
      h('strong', { text: '선생님들이 보낸 제출 파일을 이곳에 끌어다 놓으세요' }),
      h('p', { class: 'muted', text: '여러 개를 한꺼번에 놓아도 됩니다. 같은 선생님의 파일을 다시 넣으면 최근 것으로 바뀝니다.' }),
      h('div', { class: 'sp' }),
      h('div', { class: 'row', style: 'justify-content:center' }, [
        h('button', { class: 'btn', text: '파일 선택', onclick: function () { fileIn.click(); } }),
        h('button', { class: 'btn', text: '이 컴퓨터에서 작성한 문구 가져오기', title: '담당자 본인이 [문구 작성] 탭에서 쓴 내용을 파일로 저장하지 않고 바로 넣습니다.', onclick: importLocal }),
      ]), fileIn,
    ]);
    dropEl.addEventListener('dragover', function (e) { e.preventDefault(); dropEl.classList.add('over'); });
    dropEl.addEventListener('dragleave', function () { dropEl.classList.remove('over'); });
    dropEl.addEventListener('drop', function (e) { e.preventDefault(); dropEl.classList.remove('over'); importFiles(e.dataTransfer.files); });
    root.appendChild(h('section', { class: 'card' }, [h('h2', { text: '1. 제출 파일 모으기' }), h('div', { class: 'sp' }), dropEl]));
    root.appendChild(syncCard());

    // 2) 현황판
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '2. 제출 현황' }),
      h('div', { class: 'stats' }, [
        h('div', { class: 'stat ' + (missing.length ? 'bad' : 'good') }, [h('b', { text: submitted.length + ' / ' + TEACHERS.length }), h('span', { text: '제출한 교사' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(nStudents) }), h('span', { text: '학생 수(중복 제외)' })]),
        h('div', { class: 'stat ' + (tot.error ? 'bad' : 'good') }, [h('b', { text: String(tot.error) }), h('span', { text: '고쳐야 할 오류' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(tot.warn) }), h('span', { text: '확인할 주의' })]),
        h('div', { class: 'stat ' + (tot.pending ? 'bad' : '') }, [h('b', { text: String(tot.pending) }), h('span', { text: '교사가 넘긴 오류(확인 필요)' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(xc.dups.length + xc.conflicts.length) }), h('span', { text: '여러 프로그램에 든 학생' })]),
        h('div', { class: 'stat' }, [h('b', { text: String(xc.sims.length) }), h('span', { text: '서로 닮은 문구(쌍)' })]),
      ]),
      h('div', { class: 'sp' }),
      h('table', { class: 'grid' }, [h('thead', null, [h('tr', null, ['번호', '프로그램', '지도교사', '상태', '학생', '오류', '주의', '제출 시각'].map(function (t, i) { return h('th', { class: i >= 4 && i <= 6 ? 'num' : '', text: t }); }))]),
        h('tbody', null, CFG.programs.map(function (p) {
          var sub = C.subs[p.teacher], sp = sub && (sub.programs || []).filter(function (x) { return x.id === p.id; })[0];
          var mine = act.filter(function (r) { return r.p.id === p.id; });
          var er = 0, wr = 0; mine.forEach(function (r) { er += r.res.counts.error + (r.idBad ? 1 : 0); wr += r.res.counts.warn; });
          var st = !sub ? h('span', { class: 'badge error', text: '미제출' }) : ((sp && sp.none) ? h('span', { class: 'badge gray', text: '대상 학생 없음' }) : ((!sp || !mine.length) ? h('span', { class: 'badge warn', text: '학생 0명' }) : (sub.final === false ? h('span', { class: 'badge info', text: '작성 중' }) : h('span', { class: 'badge ok', text: '제출' }))));
          return h('tr', { class: sub ? '' : 'miss' }, [h('td', { text: String(p.no) }), h('td', { text: p.title }), h('td', { text: p.teacher }), h('td', null, [st]),
            h('td', { class: 'num', text: sub ? String(mine.length) : '-' }), h('td', { class: 'num', text: sub ? String(er) : '-' }), h('td', { class: 'num', text: sub ? String(wr) : '-' }), h('td', { text: sub ? fmtTime(sub.savedAt) : '' })]);
        }))]),
      h('div', { class: 'tools' }, [
        h('button', { class: 'btn', text: '미제출 선생님께 보낼 안내문', disabled: !missing.length, onclick: function () { showMessage('미제출 안내문', msgReminder(missing), '아직 제출 파일이 없는 선생님 ' + missing.length + '분께 보낼 글입니다.'); } }),
        h('button', { class: 'btn', text: '선생님별 수정 요청문', disabled: !act.length, onclick: function () { showMessage('선생님별 수정 요청문', msgFixRequests(act, xc), '오류·주의가 남은 선생님별로 구분되어 있습니다. 해당 부분만 복사해 보내세요.'); } }),
      ]),
    ]));

    // 3) 문구 점검
    var filters = [['all', '전체 ' + rows.length], ['error', '오류 있음'], ['warn', '주의 있음'], ['dup', '여러 프로그램'], ['sim', '닮은 문구'], ['edited', '담당자 수정'], ['pending', '교사가 넘긴 오류'], ['excl', '제외함']];
    function pass(r) {
      if (S.filter === 'error') return r.res.counts.error > 0 || r.idBad;
      if (S.filter === 'warn') return r.res.counts.warn > 0;
      if (S.filter === 'dup') return !!xc.dupKeys[r.key];
      if (S.filter === 'sim') return !!xc.simKeys[r.key];
      if (S.filter === 'pending') return r.pending > 0;
      if (S.filter === 'edited') return r.edited;
      if (S.filter === 'excl') return r.excl;
      return true;
    }
    var tbody = h('tbody');
    rows.filter(pass).forEach(function (r) {
      var c = r.res.counts, badges = [];
      if (r.excl) badges.push(h('span', { class: 'badge gray', text: '제외' }));
      if (r.idBad) badges.push(h('span', { class: 'badge error', text: '학번 확인' }));
      if (c.error) badges.push(h('span', { class: 'badge error', text: '오류 ' + c.error }));
      if (c.warn) badges.push(h('span', { class: 'badge warn', text: '주의 ' + c.warn }));
      if (r.pending) badges.push(h('span', { class: 'badge warn', text: '교사 확인 ' + r.pending }));
      if (c.acked) badges.push(h('span', { class: 'badge gray', text: '문제없음 처리 ' + c.acked }));
      if (xc.dupKeys[r.key]) badges.push(h('span', { class: 'badge info', text: '여러 프로그램' }));
      if (xc.simKeys[r.key]) badges.push(h('span', { class: 'badge info', text: '닮은 문구' }));
      if (r.edited) badges.push(h('span', { class: 'badge info', text: '담당자 수정' }));
      if (!badges.length) badges.push(h('span', { class: 'badge ok', text: '통과' }));
      var tr = h('tr', { class: 'click', onclick: function () { S.open[r.key] = !S.open[r.key]; render(); } }, [
        h('td', { text: r.sid || '-' }), h('td', { text: r.name }), h('td', { text: r.p.title }), h('td', { text: r.teacher }), h('td', { class: 'num', text: String(r.res.bytes) }), h('td', null, badges.reduce(function (a, b) { return a.concat([b, ' ']); }, [])),
      ]);
      tbody.appendChild(tr);
      if (S.open[r.key]) tbody.appendChild(h('tr', { class: 'detail' }, [h('td', { colspan: '6' }, [rowDetail(r, xc)])]));
    });
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '3. 문구 점검' }),
      h('p', { class: 'muted', text: '줄을 누르면 문구와 점검 결과가 펼쳐집니다. 담당자가 직접 고치면 "담당자 수정"으로 표시되어 보고서에 남습니다.' }),
      h('div', { class: 'filters' }, filters.map(function (f) { return h('button', { class: S.filter === f[0] ? 'on' : '', text: f[1], onclick: function () { S.filter = f[0]; render(); } }); })),
      rows.length ? h('table', { class: 'grid' }, [h('thead', null, [h('tr', null, ['학번', '이름', '프로그램', '지도교사', 'byte', '점검 결과'].map(function (t, i) { return h('th', { class: i === 4 ? 'num' : '', text: t }); }))]), tbody]) : h('p', { class: 'muted', text: '아직 받은 제출 파일이 없습니다.' }),
      h('div', { class: 'tools' }, [
        h('button', { class: 'btn', text: '기계적 오류 한꺼번에 고치기', disabled: !act.length, title: '기호, 날짜 형식, 띄어쓰기, 마침표처럼 뜻이 바뀌지 않는 것만 고칩니다.', onclick: function () {
          var n = 0; act.forEach(function (r) { var fx = E.autoFixAll(r.text, { cfg: CFG, selfName: r.name, otherNames: [], teacherNames: TEACHERS, acks: r.acks }); if (fx.text !== r.text) { C.edits[r.key] = fx.text; n++; } });
          saveCollector(); render(); toast(n ? n + '명의 문구를 고쳤습니다.' : '고칠 곳이 없습니다.');
        } }),
      ]),
    ]));

    // 4) 교차 점검 목록
    if (xc.conflicts.length || xc.dups.length || xc.sims.length) {
      var kids = [h('h2', { text: '4. 교차 점검' })];
      if (xc.conflicts.length) kids.push(h('div', { class: 'errbox' }, [h('b', { text: '같은 학번인데 이름이 다릅니다' }), h('ul', null, xc.conflicts.map(function (g) { return h('li', { text: g[0].sid + ' : ' + g.map(function (r) { return r.name + '(' + r.p.title + ')'; }).join(' / ') }); }))]));
      if (xc.dups.length) kids.push(h('div', { class: 'warnbox' }, [h('b', { text: '여러 프로그램에 참여한 학생 — 한 학생의 ' + CFG.area + ' 특기사항에 모두 들어가므로 합산 분량을 확인하세요' }),
        h('ul', null, xc.dups.map(function (g) {
          var sum = g.reduce(function (a, r) { return a + r.res.bytes; }, 0);
          return h('li', null, [g[0].sid + ' ' + g[0].name + ' : ' + g.map(function (r) { return r.p.title + ' ' + r.res.bytes + 'byte'; }).join(' + ') + ' = ' + sum + 'byte' + (sum > CFG.limitBytes ? ' (한도 초과)' : '') + ' ',
            h('button', { class: 'btn sm', text: '한 문구로 합치기', onclick: function () { mergeRows(g); } })]);
        }))]));
      if (xc.sims.length) kids.push(h('div', { class: 'warnbox' }, [h('b', { text: '서로 닮은 문구 — 학생의 개별 특성이 드러나도록 고쳐 달라고 요청하세요' }),
        h('ul', null, xc.sims.slice(0, 40).map(function (x) { return h('li', { text: Math.round(x.s * 100) + '% : ' + x.a.sid + ' ' + x.a.name + ' ↔ ' + x.b.sid + ' ' + x.b.name + ' (' + (x.a.teacher === x.b.teacher ? x.a.teacher : x.a.teacher + ', ' + x.b.teacher) + ')' }); })),
        xc.sims.length > 40 ? h('p', { class: 'muted', text: '외 ' + (xc.sims.length - 40) + '쌍' }) : null]));
      root.appendChild(h('section', { class: 'card' }, kids));
    }

    // 5) 내보내기
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '5. 최종 파일 만들기' }),
      h('p', { class: 'muted', text: '1학기에 제출한 학생부 입력 양식 그대로 엑셀이 만들어집니다. 파일 이름: ' + CFG.outFileName }),
      h('div', { class: 'tools' }, [
        h('button', { class: 'btn pri', text: '최종 엑셀 저장', disabled: !act.length, onclick: function () { exportXlsx(act, tot, missing, nStudents); } }),
        h('button', { class: 'btn', text: '엑셀 붙여넣기용 복사', disabled: !act.length, onclick: function () {
          var tsv = act.map(function (r) { return [r.grade, r.cls, r.num, r.name, r.text.replace(/[\t\r\n]+/g, ' ')].join('\t'); }).join('\n');
          copyText(tsv).then(function (ok) { toast(ok ? '복사했습니다. 양식의 A13 칸에 붙여넣으세요.' : '복사하지 못했습니다.'); });
        } }),
        h('button', { class: 'btn', text: '점검 보고서 저장', disabled: !rows.length, onclick: function () { download('국제화프로젝트_생기부_점검보고서_' + stamp(new Date()) + '.html', reportHtml(rows, xc, missing), 'text/html;charset=utf-8'); toast('점검 보고서를 저장했습니다. 더블클릭하면 열리고 인쇄할 수 있습니다.'); } }),
        h('button', { class: 'btn', text: '이름 없는 사본 저장', disabled: !act.length, title: '학생 이름·반·번호를 뺀 문구만 저장합니다. 외부 검토에 쓸 때 사용합니다.', onclick: function () { download('국제화프로젝트_문구_이름없는사본_' + stamp(new Date()) + '.txt', anonText(act), 'text/plain;charset=utf-8'); toast('이름을 뺀 사본을 저장했습니다.'); } }),
        h('span', { class: 'grow' }),
        h('button', { class: 'btn ghost danger', text: '취합 내용 모두 지우기', onclick: function () { if (confirm('이 컴퓨터에 모아 둔 제출 내용과 담당자 수정 내용을 모두 지울까요? 받은 제출 파일 자체는 지워지지 않습니다.')) { C = emptyC(); saveCollector(); S.open = {}; render(); } } }),
      ]),
      h('div', { class: 'note', text: '다음 순서: 최종 엑셀을 ' + CFG.reviewer + '에게 전송(취합·교무 점검) → 학년 나이스 담당 교사 → 담임교사 입력.' }),
    ]));

    // 6) 배포 전 설정
    root.appendChild(settingsCard());
    return root;
  }

  function rowDetail(r, xc) {
    var box = h('div');
    var txt = h('div', { class: 'txt' }); txt.innerHTML = markHtml(r.text, r.res.findings) || '<span style="color:#98a2b0">(문구 없음)</span>';
    box.appendChild(txt);
    if (r.edited) box.appendChild(h('p', { class: 'muted', text: '원문: ' + r.orig }));
    var finds = h('ul', { class: 'finds' });
    if (r.idBad) finds.appendChild(h('li', { class: 'error' }, [h('span', { class: 'lv', text: '오류' }), h('div', { class: 'body', text: '학년·반·번호·이름이 비었거나 수합 대상 학년이 아닙니다. 지도교사에게 확인하세요.' })]));
    renderFinds(finds, r.res.findings, {
      onFix: function (x) { C.edits[r.key] = E.applyFix(r.text, x); saveCollector(); render(); },
      onJudge: function (f, v) { var m = C.acks[r.key] = C.acks[r.key] || {}; m[f.key] = v; saveCollector(); render(); },
    });
    box.appendChild(finds);
    if (!r.res.findings.length && !r.idBad) box.appendChild(h('span', { class: 'allok', text: '기재요령 점검을 통과했습니다.' }));
    var editBtn = h('button', { class: 'btn sm', text: '문구 직접 고치기', onclick: function () {
      var ta = h('textarea'); ta.value = r.text;
      modal(r.sid + ' ' + r.name + ' 문구 고치기', [ta, h('p', { class: 'muted', text: '뜻이 바뀌는 수정은 지도교사에게 다시 받는 것이 원칙입니다. 여기서 고친 내용은 보고서에 "담당자 수정"으로 남습니다.' })], function (close) {
        return [h('button', { class: 'btn', text: '취소', onclick: close }), h('button', { class: 'btn pri', text: '저장', onclick: function () { C.edits[r.key] = ta.value.trim(); saveCollector(); close(); render(); } })];
      });
    } });
    var acts = [editBtn];
    if (r.edited) acts.push(h('button', { class: 'btn sm', text: '원문으로 되돌리기', onclick: function () { delete C.edits[r.key]; saveCollector(); render(); } }));
    acts.push(h('button', { class: 'btn sm', text: r.excl ? '다시 포함' : '최종 파일에서 제외', onclick: function () { if (r.excl) delete C.excl[r.key]; else C.excl[r.key] = 1; saveCollector(); render(); } }));
    box.appendChild(h('div', { class: 'tools' }, acts));
    return box;
  }

  // 같은 학생의 문구 여러 개를 하나로 잇는다(둘째부터 머리말을 떼고 '또한'으로 연결). 뜻은 담당자가 확인한다.
  function mergeRows(g) {
    var hd = E.head(CFG);
    var parts = g.map(function (r, i) {
      var t = r.text.trim();
      if (i === 0) return t;
      if (t.indexOf(hd) === 0) t = t.slice(hd.length).replace(/^(에 참가하여|에서|에 참여하여)\s*/, '');
      return '또한 ' + t;
    });
    var tl = []; g.forEach(function (r) { if (tl.indexOf(r.teacher) < 0) tl.push(r.teacher); });
    C.merges[g[0].key] = { keys: g.map(function (r) { return r.key; }), teachers: tl };
    C.edits[g[0].key] = parts.join(' ');
    var keep = C.acks[g[0].key] = C.acks[g[0].key] || {};
    g.forEach(function (r) { Object.keys(r.acks).forEach(function (k) { keep[k] = 1; }); });   // 합친 문구에도 '문제없음' 표시를 이어 준다
    g.slice(1).forEach(function (r) { C.excl[r.key] = 1; });
    S.open[g[0].key] = true;
    saveCollector(); render(); toast('한 문구로 합쳤습니다. 이어진 부분의 문장을 확인해 주세요.');
  }

  function exportXlsx(act, tot, missing, nStudents) {
    function go() {
      var rows = act.map(function (r) { return { grade: r.grade || '', cls: r.cls || '', num: r.num || '', name: r.name, text: r.text }; });
      var bytes = X.buildXlsx(TPL, { owner: CFG.owner, period: CFG.period, count: nStudents + '명', note: CFG.sheetNote }, rows);
      download(CFG.outFileName, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toast('최종 엑셀을 저장했습니다. 열어서 확인한 뒤 ' + CFG.reviewer + '에게 전송하세요.');
    }
    var warns = [];
    if (missing.length) warns.push('아직 제출하지 않은 선생님이 ' + missing.length + '분 있습니다: ' + missing.join(', '));
    if (tot.error) warns.push('고쳐야 할 오류가 ' + tot.error + '건 남아 있습니다.');
    if (tot.pending > 0) warns.push('교사가 \'문제없음\'으로 넘긴 오류 ' + tot.pending + '건을 아직 확인하지 않았습니다.');
    if (tot.warn) warns.push('확인하지 않은 주의가 ' + tot.warn + '건 남아 있습니다.');
    if (!warns.length) return go();
    modal('그대로 최종 엑셀을 만들까요?', [h('ul', null, warns.map(function (t) { return h('li', { text: t }); }))], function (close) {
      return [h('button', { class: 'btn pri', text: '돌아가기', onclick: close }), h('button', { class: 'btn', text: '그대로 저장', onclick: function () { close(); go(); } })];
    });
  }

  // ------------------------------------------------------------ 안내문·보고서
  function msgInvite() {
    var due = fmtDue(), link = teacherLink();
    var lines = [
      '[' + CFG.projectName + '] 생기부(' + CFG.area + ') 문구 작성 요청',
      '',
      '선생님, 안녕하세요. ' + CFG.dept + ' ' + CFG.owner + '입니다.',
      '6~8월에 지도해 주신 「' + CFG.projectName + '」에 참여한 1·2학년 학생의 ' + CFG.area + ' 특기사항 문구를 부탁드립니다.',
      '',
      '■ 방법',
      link ? '1. 아래 주소를 눌러 엽니다. (크롬·엣지·웨일에서 열리며 설치할 것이 없습니다.)\n   ' + link : '1. 첨부한 html 파일을 내려받아 더블클릭합니다. (크롬·엣지·웨일에서 열리며 인터넷 연결이 필요 없습니다.)',
      '2. 선생님 성함을 누르고 학생과 문구를 입력합니다. 엑셀에서 복사해 붙여넣어도 됩니다.',
      '3. 기재요령에 어긋나는 표현은 쓰는 동안 바로 표시되니, 표시가 사라질 때까지 고쳐 주세요.',
      link ? '4. 입력한 내용은 암호화되어 저(' + CFG.owner + ')에게 자동으로 전송됩니다. 다 쓰신 뒤 아래쪽 "작성을 마쳤습니다"에 표시해 주세요. 파일을 따로 보내실 필요는 없습니다.' : '4. 아래쪽 [제출 파일 저장]을 눌러 만들어진 파일을 저(' + CFG.owner + ')에게 메신저로 보내 주세요.',
      '',
      '■ 마감: ' + (due || '(날짜를 적어 주세요)'),
      '■ 분량: 학생당 ' + Math.floor(CFG.recBytes / 3) + '자 안팎 (' + CFG.area + ' 특기사항은 학년 전체가 ' + Math.floor(CFG.limitBytes / 3) + '자입니다)',
      '■ 형식: "' + E.head(CFG) + '에 참가하여 …함."',
      '■ 쓸 수 없는 것: 기관·단체·언론사·기업·서비스·대학·강사 이름, 학교를 알 수 있는 말, \'대회\'·수상, 해외에서 한 활동, 일반화되지 않은 영문, 「」 『』 ～ 같은 기호 (도구가 표시해 줍니다)',
      '■ 기준: 2026학년도 학교생활기록부 기재요령과 교무 유의사항 (도구의 [작성 기준] 탭에 쪽 번호와 함께 정리)',
      '■ 대상 프로그램',
    ];
    TEACHERS.forEach(function (t) { lines.push('  - ' + t + ' 선생님: ' + progsOf(t).map(function (p) { return p.title; }).join(', ')); });
    lines.push('', '기재할 학생이 없는 프로그램은 도구에서 "학생이 없습니다"에 표시' + (link ? '해 주세요.' : '한 뒤 저장해 보내 주세요.'),
      '문구는 선생님께서 직접 관찰하신 내용으로 써 주세요. 학생이 써 온 글이나 인공지능이 만든 글을 그대로 넣는 것은 기재요령에서 금지하고 있습니다.',
      '', '감사합니다.');
    return lines.join('\n');
  }
  function msgReminder(missing) {
    var due = fmtDue();
    return missing.map(function (t) {
      return t + ' 선생님, ' + CFG.dept + ' ' + CFG.owner + '입니다. 「' + CFG.projectName + '」 ' + CFG.area + ' 문구(' + progsOf(t).map(function (p) { return p.title; }).join(', ') + ') ' + (teacherLink() ? '문구를' : '제출 파일을') + ' 아직 받지 못했습니다.' +
        (due ? ' 마감은 ' + due + '입니다.' : '') + ' 기재할 학생이 없으면 도구에서 "학생이 없습니다"에 ' + (teacherLink() ? '표시해 주시면' : '표시한 뒤 저장해 보내 주시면') + ' 됩니다. 감사합니다.';
    }).join('\n\n');
  }
  function msgFixRequests(act, xc) {
    var out = [];
    TEACHERS.forEach(function (t) {
      var mine = act.filter(function (r) { return r.teacher === t; }), items = [];
      mine.forEach(function (r) {
        var fs = r.res.findings.filter(function (f) { return !f.acked && f.level !== 'info'; });
        if (r.idBad) items.push('  · ' + (r.sid || '학번 미입력') + ' ' + r.name + ': 학년·반·번호·이름을 확인해 주세요.');
        if (!fs.length) return;
        items.push('  · ' + r.sid + ' ' + r.name);
        fs.forEach(function (f) { items.push('      - [' + lvName(f) + '] ' + f.msg); });
      });
      xc.sims.forEach(function (x) { if (x.a.teacher === t && x.b.teacher === t) items.push('  · ' + x.a.sid + ' ' + x.a.name + ' ↔ ' + x.b.sid + ' ' + x.b.name + ': 두 문구가 ' + Math.round(x.s * 100) + '% 같습니다. 학생마다 다른 점이 드러나게 고쳐 주세요.'); });
      if (!items.length) return;
      out.push('▶ ' + t + ' 선생님\n' + CFG.dept + ' ' + CFG.owner + '입니다. 보내 주신 문구 가운데 기재요령 점검에서 아래 항목이 표시되었습니다. 도구에서 고친 뒤 [제출 파일 저장]으로 다시 보내 주시면 됩니다.\n' + items.join('\n'));
    });
    return out.length ? out.join('\n\n────────────\n\n') : '수정을 요청할 항목이 없습니다.';
  }
  function anonText(act) {
    var names = {}; act.forEach(function (r) { if (r.name) names[r.name] = 1; });
    var re = Object.keys(names).length ? new RegExp(Object.keys(names).sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g') : null;
    return act.map(function (r, i) { return '[학생 ' + (i + 1) + ' · ' + r.grade + '학년 · ' + r.p.title + '] ' + (re ? r.text.replace(re, '○○○') : r.text); }).join('\n\n');
  }
  function reportHtml(rows, xc, missing) {
    var act = rows.filter(function (r) { return !r.excl; });
    var css = 'body{font:14px/1.6 "Malgun Gothic",sans-serif;color:#1c2430;max-width:960px;margin:24px auto;padding:0 16px}h1{font-size:20px}h2{font-size:16px;margin-top:28px;border-bottom:2px solid #1c2430;padding-bottom:4px}table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border:1px solid #cfd6de;padding:6px 8px;text-align:left;vertical-align:top;font-size:13px}th{background:#f2f5f8}.e{color:#c5221f;font-weight:700}.w{color:#9a5b00;font-weight:700}.a{color:#6b7686}mark.error{background:#ffd2cd}mark.warn{background:#ffe9a8}mark.info{background:#dbe8f5}mark.acked{background:#eceff3}.txt{white-space:pre-wrap;word-break:break-all}.b{font-size:12px;color:#6b7686}@media print{h2{break-after:avoid}tr{break-inside:avoid}}';
    var o = ['<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>생기부 문구 점검 보고서</title><style>' + css + '</style></head><body>'];
    o.push('<h1>' + escHtml(CFG.projectName) + ' · ' + escHtml(CFG.area) + ' 문구 점검 보고서</h1>');
    o.push('<p>' + escHtml(CFG.dept) + ' · 담당 ' + escHtml(CFG.owner) + ' · 작성 ' + escHtml(fmtTime(new Date().toISOString())) + ' · 기준: 2026학년도 학교생활기록부 기재요령(고등학교), 교무 유의사항</p>');
    o.push('<h2>제출 현황</h2><table><tr><th>프로그램</th><th>지도교사</th><th>상태</th><th>학생</th><th>제출 시각</th></tr>');
    CFG.programs.forEach(function (p) {
      var sub = C.subs[p.teacher], sp = sub && (sub.programs || []).filter(function (x) { return x.id === p.id; })[0];
      var n = act.filter(function (r) { return r.p.id === p.id; }).length;
      o.push('<tr><td>' + escHtml(p.title) + '</td><td>' + escHtml(p.teacher) + '</td><td>' + (!sub ? '<span class="e">미제출</span>' : ((sp && sp.none) ? '대상 학생 없음' : '제출')) + '</td><td>' + (sub ? n : '-') + '</td><td>' + (sub ? escHtml(fmtTime(sub.savedAt)) : '') + '</td></tr>');
    });
    o.push('</table>');
    if (xc.dups.length || xc.conflicts.length || xc.sims.length) {
      o.push('<h2>교차 점검</h2><ul>');
      xc.conflicts.forEach(function (g) { o.push('<li class="e">학번 ' + escHtml(g[0].sid) + ' 이름 불일치: ' + escHtml(g.map(function (r) { return r.name + '(' + r.p.title + ')'; }).join(' / ')) + '</li>'); });
      xc.dups.forEach(function (g) { o.push('<li>여러 프로그램 참여: ' + escHtml(g[0].sid + ' ' + g[0].name + ' — ' + g.map(function (r) { return r.p.title + ' ' + r.res.bytes + 'byte'; }).join(' + ')) + '</li>'); });
      xc.sims.forEach(function (x) { o.push('<li>닮은 문구 ' + Math.round(x.s * 100) + '%: ' + escHtml(x.a.sid + ' ' + x.a.name + ' ↔ ' + x.b.sid + ' ' + x.b.name) + '</li>'); });
      o.push('</ul>');
    }
    o.push('<h2>문구별 점검 결과</h2><table><tr><th style="width:70px">학번</th><th style="width:70px">이름</th><th style="width:110px">프로그램·교사</th><th>문구</th><th style="width:34%">점검 결과</th></tr>');
    rows.forEach(function (r) {
      var fs = r.res.findings.map(function (f) { return '<div><span class="' + (f.acked ? 'a' : (f.level === 'error' ? 'e' : (f.level === 'warn' ? 'w' : 'a'))) + '">[' + lvName(f) + ']</span> ' + escHtml(f.msg) + '<div class="b">' + escHtml(f.basis) + '</div></div>'; }).join('');
      if (r.idBad) fs = '<div><span class="e">[오류]</span> 학년·반·번호·이름 확인 필요</div>' + fs;
      o.push('<tr><td>' + escHtml(r.sid || '-') + (r.excl ? '<br><span class="a">제외</span>' : '') + '</td><td>' + escHtml(r.name) + '</td><td>' + escHtml(r.p.title) + '<br>' + escHtml(r.teacher) + '</td><td class="txt">' + markHtml(r.text, r.res.findings) + '<div class="b">' + r.res.bytes + ' byte' + (r.edited ? ' · 담당자 수정(원문: ' + escHtml(r.orig) + ')' : '') + '</div></td><td>' + (fs || '통과') + '</td></tr>');
    });
    o.push('</table></body></html>');
    return o.join('');
  }

  // ------------------------------------------------------------ 배포 전 설정
  function settingsCard() {
    var fOwner = h('input', { value: CFG.owner }), fDue = h('input', { type: 'date', value: CFG.deadline || '' }), fPeriod = h('input', { value: CFG.period });
    var fRec = h('input', { type: 'number', min: '100', max: String(Math.floor(CFG.limitBytes / 3)), step: '10', value: String(Math.floor(CFG.recBytes / 3)) });
    var fSchool = h('textarea', { rows: '2' }); fSchool.value = CFG.schoolWords.join(', ');
    var fEng = h('textarea', { rows: '2' }); fEng.value = CFG.allowEnglish.join(', ');
    function read() {
      var period = fPeriod.value.trim();
      if (!/^\d{4}\.\d{2}\.\d{2}\.(-\d{4}\.\d{2}\.\d{2}\.)?$/.test(period)) { toast('활동 기간은 2026.06.01.-2026.08.26. 형식으로 적어 주세요.'); return null; }
      var rec = Math.max(100, Math.min(Math.floor(CFG.limitBytes / 3), +fRec.value || 300));
      var list = function (s) { return s.split(/[,\n]/).map(function (x) { return x.trim(); }).filter(Boolean); };
      return { _for: CFG0.version, owner: fOwner.value.trim() || CFG.owner, deadline: fDue.value || '', period: period, recBytes: rec * 3, schoolWords: list(fSchool.value), allowEnglish: list(fEng.value) };
    }
    function apply() { var ov = read(); if (!ov) return false; save('cfg', ov); CFG = mergeCfg(CFG0, ov); return true; }
    return h('section', { class: 'card' }, [
      h('h2', { text: '배포 전 설정 (담당자)' }),
      h('p', { class: 'muted', text: '선생님들께 파일을 보내기 전에 마감일과 분량을 정한 뒤 [배포용 파일 저장]을 누르세요. 설정이 들어간 새 파일이 만들어지며, 그 파일을 메신저로 보내면 됩니다.' }),
      h('div', { class: 'form' }, [
        h('label', { text: '수합 담당자' }), fOwner,
        h('label', { text: '마감일' }), fDue,
        h('label', { text: '활동 기간 표기' }), fPeriod, h('div', { class: 'help', text: '문구 머리말에 들어갑니다. 운영계획서의 1·2학년 활동 기간(6.1.~8.26.)을 기본값으로 넣었습니다.' }),
        h('label', { text: '학생당 권장 분량(자)' }), fRec, h('div', { class: 'help', text: CFG.area + ' 특기사항은 학년 전체 ' + Math.floor(CFG.limitBytes / 3) + '자입니다. 1학기 제출분은 학생당 300~350자였습니다.' }),
        h('label', { text: '학교를 알 수 있는 낱말' }), fSchool, h('div', { class: 'help', text: '쉼표로 구분합니다. 재단명·축제명·별칭이 더 있으면 추가하세요.' }),
        h('label', { text: '허용하는 영문 낱말' }), fEng, h('div', { class: 'help', text: '기재요령 예시(CEO … AI)에 일반화된 과학·기술 약어와 1학기 제출분의 J-ROTC를 더한 목록입니다.' }),
      ]),
      h('div', { class: 'tools' }, [
        h('button', { class: 'btn', text: '설정 적용', onclick: function () { if (apply()) { render(); toast('설정을 이 컴퓨터에 적용했습니다.'); } } }),
        h('button', { class: 'btn pri', text: '배포용 파일 저장', onclick: function () { if (apply()) { exportTool(); render(); } } }),
        h('button', { class: 'btn', text: '선생님께 보낼 안내문', onclick: function () { if (apply()) { render(); showMessage('안내문', msgInvite(), '배포용 파일과 함께 메신저로 보내세요.'); } } }),
      ]),
    ]);
  }
  // 현재 설정을 심은 새 도구 파일을 만든다(원본의 스타일·스크립트를 그대로 옮김)
  function exportTool() {
    var get = function (id) { return document.getElementById(id).textContent; };
    var js = function (s) { return s.replace(/</g, '\\u003c'); };
    var S1 = '<scr' + 'ipt', S2 = '</scr' + 'ipt>';
    var html = '<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + TITLE + '</title>\n<style id="css">' + get('css') + '</style>\n</head>\n<body>\n<div id="app">' + FALLBACK + '</div>\n' +
      S1 + ' type="application/json" id="cfg">' + js(JSON.stringify(CFG)) + S2 + '\n' +
      S1 + ' type="application/json" id="tpl">' + get('tpl') + S2 + '\n' +
      S1 + ' id="engine">' + get('engine') + S2 + '\n' + S1 + ' id="xlsxout">' + get('xlsxout') + S2 + '\n' + S1 + ' id="sync">' + get('sync') + S2 + '\n' + S1 + ' id="appjs">' + get('appjs') + S2 + '\n</body>\n</html>\n';
    download('국제화프로젝트_생기부_입력도구' + (CFG.deadline ? '_마감' + CFG.deadline.slice(5).replace('-', '') : '') + '.html', html, 'text/html;charset=utf-8');
    toast('배포용 파일을 저장했습니다. 이 파일을 안내문과 함께 보내세요.');
  }

  // ------------------------------------------------------------ 화면: 작성 기준
  function viewGuide() {
    var root = h('div');
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '이 도구로 하는 일' }),
      h('div', { class: 'steps' }, [
        h('div', { class: 'step' }, [h('b', null, [h('span', { class: 'n', text: '1' }), '지도교사가 작성']), '성함을 누르고 학생과 문구를 입력합니다. 기재요령에 어긋나는 표현이 쓰는 동안 표시됩니다.']),
        h('div', { class: 'step' }, [h('b', null, [h('span', { class: 'n', text: '2' }), '제출 파일 전송']), '[제출 파일 저장]으로 만든 파일을 ' + CFG.owner + ' 선생님께 메신저로 보냅니다.']),
        h('div', { class: 'step' }, [h('b', null, [h('span', { class: 'n', text: '3' }), '담당자가 취합']), '받은 파일을 한꺼번에 넣으면 제출 현황, 남은 오류, 겹치는 학생, 닮은 문구가 정리됩니다.']),
        h('div', { class: 'step' }, [h('b', null, [h('span', { class: 'n', text: '4' }), '최종 엑셀']), '학생부 입력 양식 그대로 엑셀이 만들어집니다. ' + CFG.reviewer + '에게 전송합니다.']),
      ]),
      h('div', { class: 'note', text: (syncReady() ? '입력한 내용은 이 컴퓨터에 저장되고, 암호화되어 담당자에게만 전송됩니다(담당자의 개인 키로만 풀립니다).' : '입력한 내용은 이 컴퓨터 안에만 저장되며 인터넷으로 전송되지 않습니다.') + ' 이 도구는 문구를 대신 써 주지 않고, 선생님이 쓴 문구가 기준에 맞는지만 확인합니다.' }),
    ]));
    var rules = h('section', { class: 'card' }, [h('h2', { text: '작성 기준' }), h('p', { class: 'muted', text: '2026학년도 학교생활기록부 기재요령(고등학교)의 책자 쪽 번호와 교무 유의사항, 학생부 입력 양식의 유의 사항을 근거로 했습니다.' })]);
    E.RULE_GUIDE.forEach(function (r) { rules.appendChild(h('div', { class: 'rule ' + r.lv }, [h('b', { text: r.title }), r.text, h('div', { class: 'basis', text: '근거 · ' + r.basis })])); });
    root.appendChild(rules);
    var ex = [
      ['유엔의 SDGs를 조사하고 ChatGPT로 요약함.', '국제 사회가 합의한 지속가능발전목표를 조사하고 생성형 인공지능을 활용하여 핵심 내용을 정리함.'],
      ['교내 토론 대회에 참가하여 우수상을 수상함.', '토의 활동에서 근거를 들어 주장을 펼치고 상대의 의견을 경청함.'],
      ['2026.9.21 결과 보고회에서 『전쟁과 평화』를 주제로 발표했다.', '결과 보고회(2026.09.21.)에서 전쟁과 평화를 주제로 발표함.'],
      ['송도고 대표로 상하이를 방문하여 현지 학생들과 교류함.', '교류 학교 학생들과 온라인으로 의견을 나누며 공동 과제를 수행함.'],
    ];
    root.appendChild(h('section', { class: 'card' }, [h('h2', { text: '고쳐 쓰기 예시' })].concat(ex.map(function (p) {
      return h('div', { class: 'ex' }, [h('div', { class: 'bad' }, [h('b', { text: '고치기 전' }), p[0]]), h('div', { class: 'good' }, [h('b', { text: '고친 뒤' }), p[1]])]);
    }))));
    return root;
  }

  // 창 아무 곳에나 파일을 떨어뜨려도 페이지가 바뀌지 않게 한다
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) { e.preventDefault(); });
  window.addEventListener('beforeunload', function () { flushWriter(); });
  window.addEventListener('resize', function () { comps.forEach(function (c) { c.grow(); }); });

  render();
})();
