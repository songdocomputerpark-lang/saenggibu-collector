/* app.js — 화면. 공개 사이트(teacher 모드)는 ① 문구 작성·제출 ② 제출 현황 ③ 작성 방법, 담당자용 파일(admin 모드)은 여기에 취합·점검이 더해진다. */
(function () {
  'use strict';
  var CFG0 = JSON.parse(document.getElementById('cfg').textContent);
  var TPL = JSON.parse(document.getElementById('tpl').textContent);
  var E = window.Engine, X = window.XlsxOut;
  var MODE = CFG0.mode === 'admin' ? 'admin' : 'teacher';   // 빌드할 때 정해진다. 공개 사이트에는 담당자 화면이 없다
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
  // 안내 메시지 링크의 #k=<키>: 학생별 참고 예시를 여는 열쇠. 저장해 두고 주소창에서는 바로 지운다.
  try {
    var kHit = /(?:^#|&)k=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (kHit) {
      save('exkey', kHit[1]);
      var rest = location.hash.slice(1).split('&').filter(function (x) { return x.indexOf('k=') !== 0; }).join('&');
      history.replaceState(null, '', location.pathname + location.search + (rest ? '#' + rest : ''));
    }
  } catch (e) { /* 주소를 바꿀 수 없는 환경이면 그대로 둔다 */ }
  // 주소의 #v=<열람 암호>: 제출 문구를 이름까지 전체로 보는 암호. 저장해 두고 주소창에서는 바로 지운다.
  try {
    var vHit = /(?:^#|&)v=([^&]+)/.exec(location.hash);
    if (vHit) {
      var vv = vHit[1]; try { vv = decodeURIComponent(vv); } catch (e2) { /* 그대로 쓴다 */ }
      save('viewcode', vv);
      var rest2 = location.hash.slice(1).split('&').filter(function (x) { return x.indexOf('v=') !== 0; }).join('&');
      history.replaceState(null, '', location.pathname + location.search + (rest2 ? '#' + rest2 : ''));
    }
  } catch (e) { /* 주소를 바꿀 수 없는 환경이면 그대로 둔다 */ }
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
  var tabHit = /(?:^#|&)(write|status|guide)(?:&|$)/.exec(location.hash);   // 주소 끝 #status 등으로 바로 그 탭 열기
  if (tabHit) S.tab = tabHit[1];
  if (['write', 'status', 'guide'].concat(MODE === 'admin' ? ['collect'] : []).indexOf(S.tab) < 0) S.tab = 'write';
  if (TEACHERS.indexOf(S.teacher) < 0) S.teacher = null;
  var W = null;            // 작성 중인 교사의 자료
  var comps = [];          // 화면에 올라온 학생 카드
  function emptyC() { return { subs: {}, edits: {}, excl: {}, acks: {}, merges: {} }; }
  var C = load('c', null) || emptyC();   // 취합 자료(제출본, 담당자 수정, 제외, 담당자 확인, 합친 문구)
  C.acks = C.acks || {}; C.merges = C.merges || {};
  var Cver = 0, cache = { ver: -1 };     // 취합 계산은 자료가 바뀔 때만 다시 한다
  var saveTimer = null, savedLabel = null, dockSum = null, bandEl = null;

  function loadWriter(t) {
    var d = load('w:' + t, null) || { programs: {} };
    d.final = !!d.final; d.subAt = d.subAt || ''; d.rev = 0;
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
  function saveWriterSoon() {
    if (W) { W.rev = (W.rev | 0) + 1; if (W.final) W.final = false; }   // 고치면 제출 상태가 작성 중으로 돌아간다
    clearTimeout(saveTimer); saveTimer = setTimeout(flushWriter, 500); scheduleSync(); updateBand(); setGo();
  }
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

  // ------------------------------------------------------------ 실시간 연결(암호화 전송 · 제출 현황)
  // 선생님 쪽: 입력 → 서버(구글 시트)에 평문으로 저장(설정 sync.plain 이 꺼져 있으면 예전처럼 공개 키로 암호화).  제출 현황은 학생 정보가 없는 요약(meta)만 주고받는다.
  // 담당자 쪽: 관리 암호로 전체 조회(list)해 취합에 반영한다. 예전 암호문 행은 개인 키가 있을 때만 푼다.
  // 네트워크 호출은 sync.url 로의 fetch 뿐이며, 개인 키는 밖으로 나가지 않는다.
  var SY = { sendTimer: null, sending: false, again: false, teacher: null, msg: '', msgCls: '', el: null, busy: false, goBtn: null,
    pollTimer: null, polling: false, lastPoll: 0, got: 0, cerr: '', cEl: null };
  var ST = { timer: null, busy: false, loaded: false, rows: {}, state: {}, prevAt: {}, changed: [], err: '', at: 0, view: null };
  function syncCfg() {
    var c = load('sync', null);
    if (c && typeof c.url === 'string' && c.url) return c;
    var s = CFG0.sync;
    return (s && typeof s.url === 'string' && /^https:\/\//.test(s.url)) ? { url: s.url, code: s.code || '' } : null;
  }
  function plainMode() { return !!(CFG0.sync && CFG0.sync.plain); }
  function syncReady() { return !!(CFG0.sync && (plainMode() || (CFG0.sync.pub && window.Sync)) && syncCfg()); }
  function statusReady() { return !!(CFG0.sync && CFG0.sync.room && syncCfg()); }
  function adminCode() { return CFG0.adminCode || load('admincode', ''); }
  function pollable() { return !!(CFG0.sync && CFG0.sync.room && syncCfg() && (adminCode() || load('priv', null))); }
  function pollMs() { return (CFG0.sync && CFG0.sync.pollMs) || 10000; }
  function sendMs() { return (CFG0.sync && CFG0.sync.sendMs) || 5000; }
  function retryMs() { return (CFG0.sync && CFG0.sync.retryMs) || 15000; }
  function hhmm(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function hhmmss(d) { return hhmm(d) + ':' + pad2(d.getSeconds()); }
  function reduced() { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function postJson(url, obj) {
    var ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, 20000) : null;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(obj), signal: ac ? ac.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (tm) clearTimeout(tm); return j; }, function (e) { if (tm) clearTimeout(tm); throw e; });
  }
  function syncErr(e) { var m = String((e && e.message) || e); return m === 'code' ? '제출 암호가 맞지 않습니다' : (m === 'admin' ? '관리 암호가 맞지 않습니다' : (m === 'bad' ? '서버가 요청을 받지 않았습니다' : (m === 'server' ? '서버에 문제가 생겼습니다' : ''))); }
  function privacyLine() {
    if (syncReady()) return '입력한 내용은 담당자의 구글 시트로 전송됩니다(사이트에는 공개되지 않음)';
    return location.protocol === 'file:' ? '인터넷 연결 없이 이 파일만으로 동작합니다' : '입력한 내용은 이 컴퓨터에만 저장됩니다';
  }

  // ---- 학생 정보가 없는 요약(meta): 학생 수, 프로그램별 학생 수(-1 = 학생 없음), 고칠 곳, 확인할 곳
  function metaOf(sub) {
    var names = [], n = 0, e = 0, w = 0, p = {};
    sub.programs.forEach(function (pg) { pg.entries.forEach(function (en) { if (en.name) names.push(en.name); }); });
    sub.programs.forEach(function (pg) {
      if (pg.none) { p[pg.id] = -1; return; }
      p[pg.id] = pg.entries.length; n += pg.entries.length;
      if (!pg.entries.length) e++;
      pg.entries.forEach(function (en) {
        var acks = {}; (en.acks || []).forEach(function (k) { acks[k] = 1; });
        var chk = E.check(en.text, { cfg: CFG, selfName: en.name, otherNames: names, teacherNames: TEACHERS, acks: acks });
        e += chk.counts.error; w += chk.counts.warn;
        if (!en.grade || !en.cls || !en.num || !en.name) e++;
      });
    });
    return JSON.stringify({ f: sub.final ? 1 : 0, n: n, p: p, e: e, w: w });
  }

  // ---- 선생님 쪽: 자동 저장(작성 중)과 제출
  function setSyncMsg(msg, cls) { SY.msg = msg; SY.msgCls = cls || ''; if (SY.el) { SY.el.textContent = msg; SY.el.className = 'syncst ' + (cls || ''); } }
  function scheduleSync(ms) {
    if (!W || !syncReady()) return;
    SY.teacher = W.teacher;
    clearTimeout(SY.sendTimer); SY.sendTimer = setTimeout(sendNow, ms == null ? sendMs() : ms);
    setSyncMsg('저장 대기 중…', 'wait');
  }
  // 교사 t 의 지금 입력을 제출본으로 만든다(화면에 올라온 교사가 아니면 저장된 임시본으로)
  function subFor(t) {
    if (W && W.teacher === t) return buildSubmission();
    var d = load('w:' + t, null); if (!d || !d.programs) return null;
    var keep = W; W = d; W.teacher = t;
    try { return buildSubmission(); } finally { W = keep; }
  }
  // 한 번 보낸다. 실패하면 예외. final 이 주어지면 제출(true)·작성 중(false)으로 못 박는다.
  async function putSub(t, final) {
    flushWriter();
    var sub = subFor(t); if (!sub) throw new Error('empty');
    if (final != null) sub.final = !!final;
    var sc = syncCfg();
    var req = { op: 'put', room: CFG0.sync.room, who: TEACHERS.indexOf(t), at: sub.savedAt, code: sc.code || '', meta: metaOf(sub) };
    if (plainMode()) req.sub = sub; else req.blob = await window.Sync.seal(sub, CFG0.sync.pub);
    var j = await postJson(sc.url, req);
    if (!j || !j.ok) throw new Error((j && j.err) || 'fail');
    return sub;
  }
  async function sendNow() {
    clearTimeout(SY.sendTimer); SY.sendTimer = null;
    var t = SY.teacher || (W && W.teacher);
    if (!t || !syncReady()) return;
    if (SY.sending) { SY.again = true; return; }
    SY.sending = true;
    setSyncMsg('저장하는 중…', 'wait');
    try {
      await putSub(t);
      setSyncMsg('자동 저장됨 ' + hhmm(new Date()), 'ok');
    } catch (e) {
      setSyncMsg('서버에 보내지 못했습니다 · 다시 시도 중', 'bad');
      clearTimeout(SY.sendTimer); SY.sendTimer = setTimeout(sendNow, retryMs());
    } finally {
      SY.sending = false;
      if (SY.again) { SY.again = false; scheduleSync(2000); }
    }
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function submitNow() {
    if (SY.busy || !W) return;
    flushWriter(); refreshAll();
    var pr = submitProblems();
    if (!pr.problems.length) return doSubmit();
    modal('제출하기 전에 확인해 주세요', [h('ul', null, pr.problems.map(function (t) { return h('li', { text: t }); })), h('p', { class: 'muted', text: '그대로 제출해도 되지만, 담당자가 취합할 때 같은 항목이 다시 표시됩니다.' })], function (close) {
      return [h('button', { class: 'btn pri', text: '돌아가서 고치기', onclick: close }), h('button', { class: 'btn', text: '그대로 제출', onclick: function () { close(); doSubmit(); } })];
    });
  }
  async function doSubmit() {
    var Wt = W, t = Wt.teacher;
    if (!syncReady()) return submitFail('서버 주소가 아직 연결되어 있지 않습니다.');
    SY.busy = true; setGo();
    clearTimeout(SY.sendTimer); SY.sendTimer = null;
    for (var i = 0; SY.sending && i < 100; i++) await sleep(100);   // 진행 중인 자동 저장이 끝나기를 기다린다
    var rev0 = Wt.rev | 0, prevFinal = Wt.final;
    Wt.final = true;
    try {
      var sub = await putSub(t, true);
      Wt.subAt = sub.savedAt; Wt.final = ((Wt.rev | 0) === rev0);   // 보내는 사이에 또 고쳤다면 작성 중으로 둔다
      save('w:' + t, Wt);
      SY.busy = false; setGo(); updateBand();
      setSyncMsg('제출됨 ' + hhmm(new Date()), 'ok');
      if (W === Wt) successModal(sub);
    } catch (e) {
      Wt.final = prevFinal; save('w:' + t, Wt);
      SY.busy = false; setGo(); updateBand();
      var why = syncErr(e);
      setSyncMsg('제출하지 못했습니다', 'bad');
      submitFail('서버에 연결하지 못했습니다' + (why ? ' (' + why + ')' : '') + '.');
    }
  }
  function submitFail(reason) {
    var lnk = h('button', { class: 'lnk', text: '제출 파일 저장', onclick: function () { fileSubmit(); } });
    modal('제출하지 못했습니다', [
      h('p', { text: reason + ' 입력한 내용은 이 컴퓨터에 그대로 남아 있습니다.' }),
      h('p', { class: 'muted' }, ['인터넷 연결을 확인하고 다시 눌러 주세요. 계속 안 되면 ', lnk, '으로 파일을 저장해 ' + CFG.owner + ' 선생님께 메신저로 보내 주세요.']),
    ], function (close) {
      return [h('button', { class: 'btn', text: '닫기', onclick: close }), h('button', { class: 'btn pri', text: '다시 제출', onclick: function () { close(); submitNow(); } })];
    });
  }
  function okSvg() {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 80 80'); s.setAttribute('class', 'okmark'); s.setAttribute('aria-hidden', 'true');
    var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '40'); c.setAttribute('cy', '40'); c.setAttribute('r', '36'); c.setAttribute('class', 'okc');
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M24 41 L35 52 L56 29'); p.setAttribute('class', 'okp');
    s.appendChild(c); s.appendChild(p);
    return s;
  }
  function successModal(sub) {
    var tot = 0; sub.programs.forEach(function (p) { if (!p.none) tot += p.entries.length; });
    var list = h('ul', { class: 'sumlist' }, sub.programs.map(function (p) {
      return h('li', null, [h('span', { text: p.title }), h('b', { text: p.none ? '학생 없음' : p.entries.length + '명' })]);
    }));
    var bg = modal('제출이 완료되었습니다', [
      h('div', { class: 'okwrap' }, [okSvg()]),
      h('p', { class: 'okmsg', text: sub.teacher + ' 선생님, 수고하셨습니다. ' + hhmm(new Date(sub.savedAt)) + '에 ' + CFG.owner + ' 선생님께 전달했습니다.' }),
      list,
      h('p', { class: 'muted', text: '합계 학생 ' + tot + '명 · 제출한 뒤에 고치면 다시 제출해 주세요.' }),
    ], function (close) {
      return [
        h('button', { class: 'btn', text: '엑셀로 받기(보관용)', onclick: function () { saveOwnXlsx(); } }),
        h('button', { class: 'btn pri', text: '제출 현황 보기', onclick: function () { close(); S.tab = 'status'; save('tab', S.tab); render(); window.scrollTo(0, 0); } }),
      ];
    });
    bg.firstChild.classList.add('okmodal');
    confetti(120);
  }

  // ---- 색종이(캔버스)
  function confetti(n) {
    if (reduced()) return;
    var cv = document.createElement('canvas'); cv.className = 'confetti'; cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.max(300, window.innerWidth); cv.height = Math.max(300, window.innerHeight);
    var g = cv.getContext && cv.getContext('2d'); if (!g) return;
    document.body.appendChild(cv);
    var cols = ['#4f46e5', '#7c3aed', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#ec4899'], ps = [], i, DUR = 2800, t0 = Date.now();
    for (i = 0; i < n; i++) ps.push({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.4, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, s: 6 + Math.random() * 7, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, c: cols[Math.floor(Math.random() * cols.length)] });
    (function frame() {
      var el = Date.now() - t0; g.clearRect(0, 0, cv.width, cv.height);
      ps.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - el / DUR); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); g.restore();
      });
      if (el < DUR) requestAnimationFrame(frame);
    })();
    setTimeout(function () { if (cv.parentNode) cv.remove(); }, DUR + 300);
  }

  // ---- 제출 현황(선생님·담당자 공통): 10초마다 status 조회, 창이 보일 때만
  function parseMeta(s) {
    var m = null; try { m = typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { m = null; }
    if (!m || typeof m !== 'object') m = {};
    var p = {}; if (m.p && typeof m.p === 'object') Object.keys(m.p).forEach(function (k) { p[k] = +m.p[k] || 0; });
    return { f: +m.f === 1 ? 1 : 0, n: +m.n || 0, p: p, e: +m.e || 0, w: +m.w || 0, ok: m.f != null };
  }
  function stateOf(i) { var r = ST.rows[i]; return r ? (r.meta.f === 1 ? 'done' : 'draft') : 'none'; }
  var STATE_TXT = { none: '미제출', draft: '작성 중', done: '제출 완료' };
  function stopStatus() { clearTimeout(ST.timer); ST.timer = null; }
  function scheduleStatus(ms) { stopStatus(); ST.timer = setTimeout(function () { ST.timer = null; if (S.tab === 'status' && document.visibilityState !== 'hidden') statusOnce(); }, ms); }
  async function statusOnce() {
    if (ST.busy || !statusReady()) return;
    ST.busy = true;
    try {
      var sc = syncCfg();
      var j = await postJson(sc.url, { op: 'status', room: CFG0.sync.room, code: sc.code || '' });
      if (!j || !j.ok || !Array.isArray(j.rows)) throw new Error((j && j.err) || 'fail');
      ST.err = ''; ST.at = Date.now();
      applyStatus(j.rows);
    } catch (e) { ST.err = 'conn'; }
    finally {
      ST.busy = false; paintStatus();
      if (S.tab === 'status' && document.visibilityState !== 'hidden') scheduleStatus(pollMs());
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (S.tab === 'status' && document.visibilityState === 'visible' && !ST.busy) { stopStatus(); statusOnce(); }
    else if (document.visibilityState === 'hidden') stopStatus();
  });
  function names3(ids) { var n = ids.map(function (i) { return TEACHERS[i]; }); return n.length > 3 ? n.slice(0, 3).join(', ') + ' 외 ' + (n.length - 3) + '명' : n.join(', '); }
  function applyStatus(rows) {
    var map = {};
    rows.forEach(function (r) {
      var w = +(r && r.who);
      if (!r || !(w >= 0 && w < TEACHERS.length) || r.at == null) return;
      var at = String(r.at);
      if (!map[w] || at > map[w].at) map[w] = { at: at, meta: parseMeta(r.meta) };
    });
    var had = ST.loaded, prev = ST.state, prevAt = ST.prevAt, now = {}, nat = {}, changed = [], done = [];
    ST.rows = map;
    TEACHERS.forEach(function (t, i) {
      now[i] = stateOf(i); nat[i] = map[i] ? map[i].at : '';
      if (!had) return;
      if (prev[i] !== now[i]) { changed.push(i); if (now[i] === 'done') done.push(i); }
      else if (now[i] === 'done' && prevAt[i] !== nat[i]) { changed.push(i); done.push(i); }
    });
    var allBefore = had && TEACHERS.every(function (t, i) { return prev[i] === 'done'; });
    var allNow = TEACHERS.every(function (t, i) { return now[i] === 'done'; });
    ST.state = now; ST.prevAt = nat; ST.loaded = true; ST.changed = changed;
    if (had && allNow && !allBefore) { toast('모든 선생님이 제출했습니다. 감사합니다.'); confetti(180); }
    else if (done.length) toast(names3(done) + ' 선생님이 제출했습니다');
  }
  function sv(tag, a) { var el = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(a || {}).forEach(function (k) { el.setAttribute(k, a[k]); }); return el; }
  function agoText(iso) {
    var t = new Date(iso).getTime(); if (isNaN(t)) return '';
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return '방금 전';
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    return Math.floor(s / 86400) + '일 전';
  }
  function countTo(el, to) {
    var from = +(el._v || 0); el._v = to;
    clearInterval(el._t);
    if (from === to || reduced()) { el.textContent = String(to); return; }
    var k = 0, N = 14;
    el._t = setInterval(function () { k++; el.textContent = String(Math.round(from + (to - from) * Math.min(1, k / N))); if (k >= N) { clearInterval(el._t); el.textContent = String(to); } }, 40);
  }
  var DONUT_R = 56, DONUT_L = 2 * Math.PI * DONUT_R;
  function viewStatus() {
    var root = h('div');
    if (!statusReady()) {
      root.appendChild(h('section', { class: 'card empty' }, [h('h2', { text: '제출 현황' }), h('p', { class: 'muted', text: '실시간 제출 현황은 서버 주소가 연결되면 이곳에 표시됩니다. 아직 연결되지 않았다면 [문구 작성·제출] 탭에서 입력해 두고, 제출은 제출하기 버튼의 안내를 따라 주세요.' })]));
      return root;
    }
    var V = { cards: {}, lg: {} };
    var svg = sv('svg', { viewBox: '0 0 140 140', class: 'donut', role: 'img', 'aria-label': '제출 현황 도넛 그래프' });
    svg.appendChild(sv('circle', { cx: 70, cy: 70, r: DONUT_R, class: 'dtrack' }));
    V.sDraft = sv('circle', { cx: 70, cy: 70, r: DONUT_R, class: 'dseg draft', transform: 'rotate(-90 70 70)' });
    V.sDone = sv('circle', { cx: 70, cy: 70, r: DONUT_R, class: 'dseg done', transform: 'rotate(-90 70 70)' });
    [V.sDraft, V.sDone].forEach(function (c) { c.style.strokeDasharray = '0 ' + DONUT_L; c.style.strokeDashoffset = '0'; svg.appendChild(c); });
    V.num = h('b', { class: 'dc-n', text: '0' }); V.tot = h('span', { class: 'dc-t', text: ' / ' + TEACHERS.length + '명 제출' });
    V.liveTxt = h('span', { text: '연결하는 중…' });
    V.live = h('div', { class: 'live wait' }, [h('i'), V.liveTxt]);
    function lg(k, cls) { V.lg[k] = h('b', { text: '0' }); return h('li', null, [h('i', { class: 'dot ' + cls }), STATE_TXT[k], V.lg[k]]); }
    root.appendChild(h('section', { class: 'card hero-st' }, [
      h('div', { class: 'donut-wrap' }, [svg, h('div', { class: 'donut-c' }, [V.num, V.tot])]),
      h('div', { class: 'hero-side' }, [h('h2', { text: '제출 현황' }), V.live, h('ul', { class: 'legend' }, [lg('done', 'done'), lg('draft', 'draft'), lg('none', 'none')]),
        h('p', { class: 'muted', text: '학생 이름과 문구는 이 화면에 표시되지 않습니다. 학생 수와 점검 결과 건수만 보입니다.' })]),
    ]));
    var grid = h('div', { class: 'tgrid' });
    TEACHERS.forEach(function (t, i) {
      var c = { av: h('div', { class: 'av c' + (i % 6), text: t.charAt(0) }), badge: h('span', { class: 'sbadge' }), chips: h('div', { class: 'pchips' }), ago: h('span', { class: 'ago' }), chk: h('span', { class: 'chkwrap' }) };
      c.btn = h('button', { class: 'btn sm tc-txt', type: 'button', text: '제출 문구 보기', onclick: function () { showTexts(i); } }); c.btn.hidden = true;
      c.el = h('div', { class: 'tcard st-none' + (S.teacher === t ? ' me' : ''), 'data-who': String(i) }, [
        c.av, h('div', { class: 'tc-main' }, [h('div', { class: 'tc-top' }, [h('b', { class: 'tc-name', text: t }), c.badge]), c.chips, h('div', { class: 'tc-foot' }, [c.ago, c.chk]), h('div', { class: 'tc-act' }, [c.btn])]),
      ]);
      V.cards[i] = c; grid.appendChild(c.el);
    });
    V.grid = grid; root.appendChild(grid);
    ST.view = V;
    paintStatus(true);
    return root;
  }
  function paintStatus(first) {
    var V = ST.view; if (!V) return;
    var n = TEACHERS.length, c = { none: 0, draft: 0, done: 0 };
    TEACHERS.forEach(function (t, i) { c[stateOf(i)]++; });
    var dl = c.done / n * DONUT_L, pl = c.draft / n * DONUT_L;
    function seg(el, len, off) { setTimeout(function () { el.style.strokeDasharray = len + ' ' + (DONUT_L - len); el.style.strokeDashoffset = String(-off); }, first ? 60 : 0); }
    seg(V.sDone, dl, 0); seg(V.sDraft, pl, dl);
    countTo(V.num, c.done);
    V.lg.done.textContent = String(c.done); V.lg.draft.textContent = String(c.draft); V.lg.none.textContent = String(c.none);
    if (ST.err) { V.live.className = 'live bad'; V.liveTxt.textContent = '연결이 잠시 끊겼습니다 · 다시 시도 중'; }
    else if (ST.loaded) { V.live.className = 'live'; V.liveTxt.textContent = '실시간 · ' + hhmmss(new Date(ST.at)) + ' 갱신'; }
    else { V.live.className = 'live wait'; V.liveTxt.textContent = '연결하는 중…'; }
    TEACHERS.forEach(function (t, i) {
      var cd = V.cards[i], st = stateOf(i), r = ST.rows[i];
      cd.el.className = 'tcard st-' + st + (S.teacher === t ? ' me' : '') + (V.cards[i].glow ? ' glow' : '');
      cd.badge.className = 'sbadge ' + st; cd.badge.textContent = ST.loaded ? STATE_TXT[st] : '확인 중';
      cd.chips.innerHTML = '';
      progsOf(t).forEach(function (p) {
        var k = r ? r.meta.p[p.id] : null, txt = null;
        if (r && k != null) txt = k < 0 ? '학생 없음' : k + '명';
        cd.chips.appendChild(h('span', { class: 'pchip' + (k != null && k < 0 ? ' zero' : '') }, [p.title, txt ? h('b', { text: txt }) : null]));
      });
      cd.btn.hidden = !r;
      cd.ago.textContent = r ? agoText(r.at) : (ST.loaded ? '아직 받은 내용이 없습니다' : '');
      cd.chk.innerHTML = '';
      if (r && r.meta.ok) {
        if (!r.meta.e) cd.chk.appendChild(h('span', { class: 'kchip ok', text: '기준 점검 통과' }));
        else cd.chk.appendChild(h('span', { class: 'kchip bad', text: '고칠 곳 ' + r.meta.e }));
        if (r.meta.w) cd.chk.appendChild(h('span', { class: 'kchip warn', text: '확인할 곳 ' + r.meta.w }));
      }
    });
    (ST.changed || []).forEach(function (i) {
      var cd = V.cards[i]; if (!cd) return;
      cd.glow = true; cd.el.classList.add('glow');
      setTimeout(function () { cd.glow = false; cd.el.classList.remove('glow'); }, 3200);
    });
    ST.changed = [];
  }

  // ---- 제출 문구 보기: texts 요청(학생 이름은 서버에서 가려져 옴). 창을 열 때마다 새로 받는다.
  function showTexts(i) {
    var t = TEACHERS[i], body = h('div', { class: 'txbody' }, [h('p', { class: 'muted', text: '문구를 불러오는 중…' })]), vbox = h('div', { class: 'txview' }), note = h('p', { class: 'muted', text: '학생 이름은 가려서 보여 줍니다. 문구는 참고·점검용이며 복사해 다른 곳에 올리지 마세요.' });
    var bg = modal(t + ' 선생님이 낸 문구', [note, vbox, body], function (close) { return [h('button', { class: 'btn', text: '닫기', onclick: close })]; });
    function fail() { body.textContent = ''; body.appendChild(h('p', { class: 'muted', text: '문구를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요.' })); }
    function paintView(full) {
      vbox.textContent = '';
      if (CFG0.sync && CFG0.sync.viewCode) { note.textContent = '문구는 참고·점검용이며 복사해 다른 곳에 올리지 마세요.'; return; }   // 설정에 열람 암호가 있으면 누구나 전체 보기(입력칸 없음)
      var vc = load('viewcode', '');
      note.textContent = full ? '문구는 참고·점검용이며 복사해 다른 곳에 올리지 마세요.' : '학생 이름은 가려서 보여 줍니다. 문구는 참고·점검용이며 복사해 다른 곳에 올리지 마세요.';
      if (full === 1) {
        vbox.appendChild(h('p', { class: 'muted', text: '열람 암호로 전체를 보고 있습니다' }));
        vbox.appendChild(h('button', { class: 'btn sm', type: 'button', text: '암호 지우기', onclick: function () { drop('viewcode'); go(); } }));
        return;
      }
      if (full === 0) vbox.appendChild(h('p', { class: 'muted', text: '이름은 가려져 있습니다. 열람 암호를 넣으면 전체가 보입니다' }));
      var inp = h('input', { type: 'text', class: 'txvin', placeholder: '열람 암호(선생님 안내문에 있음)', 'aria-label': '열람 암호', autocomplete: 'off', value: vc });
      var ap = function () { var v = inp.value.trim(); if (v) save('viewcode', v); else drop('viewcode'); go(); };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ap(); });
      vbox.appendChild(h('div', { class: 'txvrow' }, [inp, h('button', { class: 'btn sm', type: 'button', text: '적용', onclick: ap })]));
    }
    var seq = 0;
    function go() {
    var my = ++seq, sc = syncCfg();
    body.textContent = ''; body.appendChild(h('p', { class: 'muted', text: '문구를 불러오는 중…' }));
    if (!sc || !CFG0.sync || !CFG0.sync.room) { fail(); return; }
    var req = { op: 'texts', room: CFG0.sync.room, code: sc.code || '' }, vc0 = CFG0.sync.viewCode || load('viewcode', ''); if (vc0) req.view = String(vc0);
    postJson(sc.url, req).then(function (j) {
      if (my !== seq) return;
      if (j && j.ok) paintView(+j.full === 1 ? 1 : 0);
      if (!bg.parentNode) return;
      if (!j || !j.ok || !Array.isArray(j.rows)) throw new Error('fail');
      var row = null;
      j.rows.forEach(function (r) { if (r && +r.who === i && (!row || String(r.at) > String(row.at))) row = r; });
      body.textContent = '';
      if (!row || !Array.isArray(row.programs)) { body.appendChild(h('p', { class: 'muted', text: '아직 받은 문구가 없습니다.' })); return; }
      var at = new Date(row.at), atTxt = isNaN(at.getTime()) ? '' : (' · 저장 ' + (at.getMonth() + 1) + '월 ' + at.getDate() + '일 ' + hhmm(at));
      body.appendChild(h('p', { class: 'txstate' }, [h('span', { class: 'sbadge ' + (+row.f === 1 ? 'done' : 'draft'), text: +row.f === 1 ? '제출 완료' : '작성 중' }), atTxt]));
      row.programs.forEach(function (pg) {
        var ents = Array.isArray(pg.entries) ? pg.entries : [];
        var sec = h('section', { class: 'txprog' }, [h('h4', { text: String(pg.title || pg.id || '') })]);
        if (pg.none) sec.appendChild(h('p', { class: 'muted', text: '학생 없음' }));
        else if (!ents.length) sec.appendChild(h('p', { class: 'muted', text: '입력한 학생이 없습니다.' }));
        ents.forEach(function (en) {
          var text = String(en.text || ''), chk = E.check(text, { cfg: CFG, selfName: String(en.name || ''), otherNames: [], teacherNames: TEACHERS, acks: {} });
          var chips = h('span', { class: 'chkwrap' });
          chips.appendChild(h('span', { class: 'kchip ' + (chk.counts.error ? 'bad' : 'ok'), text: chk.counts.error ? '고칠 곳 ' + chk.counts.error : '기준 점검 통과' }));
          if (chk.counts.warn) chips.appendChild(h('span', { class: 'kchip warn', text: '확인할 곳 ' + chk.counts.warn }));
          var by = +en.bytes >= 0 && en.bytes != null && en.bytes !== '' ? +en.bytes : chk.bytes;
          sec.appendChild(h('div', { class: 'txent' }, [
            h('div', { class: 'txhead' }, [h('b', { text: [en.grade ? en.grade + '학년' : '', en.cls ? en.cls + '반' : '', en.num ? en.num + '번' : '', en.name || ''].filter(Boolean).join(' ') }),
              h('span', { class: 'cnt', text: chk.chars + '자 · ' + by + ' byte' }), chips]),
            h('pre', { class: 'msg', text: text })]));
        });
        body.appendChild(sec);
      });
    }).catch(function () { if (bg.parentNode && my === seq) fail(); });
    }
    paintView(null); go();
  }

  // ---- 담당자 쪽: 받은 제출본을 취합에 반영
  function stopPoll() { clearTimeout(SY.pollTimer); SY.pollTimer = null; }
  function schedulePoll(ms) { stopPoll(); SY.pollTimer = setTimeout(function () { SY.pollTimer = null; pollOnce(false); }, ms); }
  function cStatText() {
    if (!CFG0.sync) return '이 도구에는 실시간 수합 설정이 들어 있지 않습니다.';
    if (!syncCfg()) return '웹 앱 주소를 넣으면 시작됩니다.';
    if (!adminCode() && !load('priv', null)) return '관리 암호를 넣으면 시작됩니다.';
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
      var j = await postJson(sc.url, { op: 'list', room: CFG0.sync.room, code: sc.code || '', all: true, admin: adminCode() });
      if (!j || !j.ok || !Array.isArray(j.rows)) throw new Error((j && j.err) || 'fail');
      var best = {}, who = {}, i, rw, t;
      for (i = 0; i < j.rows.length; i++) {
        rw = j.rows[i]; t = TEACHERS[rw.who]; if (!t) continue;
        who[t] = 1;
        // 이미 받은 것과 같거나 더 오래된 기록은 풀어 볼 필요가 없다
        if (C.subs[t] && String(C.subs[t].savedAt) >= String(rw.at)) continue;
        try {
          var s = null;
          try { s = JSON.parse(rw.blob); } catch (e0) { s = null; }
          if (!s || s.app !== 'ips-record') s = (priv && window.Sync) ? await window.Sync.open(rw.blob, priv) : null;
          if (s && s.app === 'ips-record' && s.teacher === t && (!best[t] || String(s.savedAt) > String(best[t].savedAt))) best[t] = s;
        } catch (e) { /* 풀리지 않는 행(다른 키로 만든 것 등)은 건너뛴다 */ }
      }
      SY.cerr = ''; SY.lastPoll = Date.now(); SY.got = Object.keys(who).length;
      if (document.querySelector('.modal-bg')) { setCStat(); return; }   // 창이 떠 있으면 다음 차례에 반영
      var changed = false, touched = false;
      Object.keys(best).forEach(function (k) {
        try { var a = acceptSub(best[k]); if (a.changed) changed = true; if (a.res === 'new' || a.res === 'same') touched = true; } catch (e2) { /* 형식이 맞지 않는 제출본은 건너뛴다 */ }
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
    var sc = syncCfg() || {};
    var fUrl = h('input', { value: sc.url || '', placeholder: 'https://script.google.com/macros/s/…/exec', 'aria-label': '웹 앱 주소' });
    var fCode = h('input', { value: sc.code || '', placeholder: '제출 암호(없으면 비워 둠)', 'aria-label': '제출 암호' });
    var fAdm = h('input', { type: 'password', value: load('admincode', ''), placeholder: '관리 암호', 'aria-label': '관리 암호' });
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
    fAdm.addEventListener('change', function () { var v = fAdm.value.trim(); if (v) save('admincode', v); else drop('admincode'); SY.cerr = ''; SY.lastPoll = 0; setCStat(); if (pollable()) schedulePoll(300); else render(); });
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
    card.appendChild(h('p', { class: 'muted', text: '제출 내용은 담당자 구글 시트의 \'문구\' 탭에서 바로 볼 수 있고, 이 파일은 점검·엑셀 내보내기에 씁니다. 이 창이 열려 있는 동안 주기적으로 받아 아래 취합에 반영합니다. 웹 앱 주소는 보통 설정 파일에 들어 있으니 비워 둬도 됩니다.' }));
    card.appendChild(h('div', { class: 'form' }, [
      h('label', { text: '웹 앱 주소' }), fUrl,
      h('label', { text: '제출 암호(선택)' }), fCode,
      h('label', { text: '관리 암호' }), CFG0.adminCode ? h('span', { text: '이 파일에 들어 있음' }) : fAdm,
      h('label', { text: '개인 키(예전 암호문용)' }), h('span', { text: hasKey ? '이 컴퓨터에 불러와 있음' : '예전 암호문 제출본이 있을 때만 필요' }),
    ]));
    card.appendChild(h('div', { class: 'tools' }, [
      h('button', { class: 'btn', text: '개인 키 파일 불러오기', onclick: function () { keyIn.click(); } }),
      h('button', { class: 'btn', text: '지금 확인', disabled: !pollable(), onclick: function () { SY.cerr = ''; pollOnce(); } }),
      h('button', { class: 'btn ghost danger', text: '개인 키 지우기', disabled: !hasKey, onclick: function () { if (confirm('이 컴퓨터에 불러온 개인 키를 지울까요? 실시간 수합이 멈추며, 키 파일이 있어야 다시 시작할 수 있습니다.')) { drop('priv'); SY.lastPoll = 0; render(); } } }),
      keyIn,
    ]));
    card.appendChild(h('div', { class: 'sp' }));
    card.appendChild(SY.cEl);
    return card;
  }

  // ------------------------------------------------------------ 화면: 공통 틀
  function tabList() {
    return MODE === 'admin'
      ? [['write', '① 문구 작성·제출'], ['status', '② 제출 현황'], ['collect', '③ 취합·점검 (담당자)'], ['guide', '④ 작성 방법']]
      : [['write', '① 문구 작성·제출'], ['status', '② 제출 현황'], ['guide', '③ 작성 방법']];
  }
  function render() {
    flushWriter(); stopPoll(); stopStatus();
    comps = []; PROG = {}; exHost = null; savedLabel = null; dockSum = null; bandEl = null; SY.el = null; SY.cEl = null; SY.goBtn = null; ST.view = null;
    app.innerHTML = '';
    var due = fmtDue();
    app.appendChild(h('header', { class: 'top' }, [h('div', { class: 'wrap hero' }, [
      h('div', { class: 'brand' }, [
        h('div', { class: 'eyebrow', text: CFG.dept + (MODE === 'admin' ? ' · 담당자용' : '') }),
        h('h1', { text: CFG.projectName + ' · ' + CFG.area + ' 문구 수합' }),
        h('div', { class: 'sub', text: '1·2학년 · 2학기 · ' + privacyLine() }),
      ]),
      due ? h('div', { class: 'due', text: '마감 ' + due + ' · ' + dday() }) : null,
    ])]));
    app.appendChild(h('nav', { class: 'tabs', role: 'tablist' }, [h('div', { class: 'wrap' }, [h('div', { class: 'seg' }, tabList().map(function (t) {
      return h('button', { class: S.tab === t[0] ? 'on' : '', role: 'tab', 'aria-selected': S.tab === t[0] ? 'true' : 'false', text: t[1], onclick: function () { S.tab = t[0]; save('tab', S.tab); render(); window.scrollTo(0, 0); } });
    }))])]));
    var main = h('main', { class: 'wrap' });
    main.appendChild(S.tab === 'write' ? viewWrite() : (S.tab === 'status' ? viewStatus() : (S.tab === 'collect' ? viewCollect() : viewGuide())));
    app.appendChild(main);
    if (S.tab === 'write' && S.teacher) app.appendChild(dock());
    requestAnimationFrame(refreshAll);
    updateBand();
    if (S.tab === 'status' && statusReady() && document.visibilityState !== 'hidden') statusOnce();
    if (S.tab === 'collect' && pollable()) schedulePoll(Math.max(300, pollMs() - (Date.now() - SY.lastPoll)));
  }

  // ------------------------------------------------------------ 학생별 참고 예시(암호화된 묶음 · 주소의 #k= 키로 연다)
  // 예시 묶음은 사이트에 암호문으로만 들어 있다. 입력 문구를 대신 써 주지 않으며, 복사 단추도 없다.
  var EXENC = null;
  try { var exEl = document.getElementById('ex'); if (exEl) EXENC = JSON.parse(exEl.textContent); } catch (e) { EXENC = null; }
  var EX = { key: null, state: 'none', data: null };   // state: none(키 없음) · wait · bad · ok
  var exHost = null, exOpen = true, PROG = {};
  function exLoad() {
    if (!EXENC) return;
    var k = CFG0.exKey || load('exkey', '');   // 공개 묶음은 설정의 열쇠로 바로 열린다
    if (!k) { EX = { key: null, state: 'none', data: null }; return; }
    if (EX.key === k) return;
    EX = { key: k, state: 'wait', data: null };
    Promise.resolve().then(function () { return window.Sync.openEx(EXENC, k); }).then(function (d) {
      if (EX.key !== k) return;
      if (!d || !Array.isArray(d.items)) throw new Error('bad');
      EX.data = d; EX.state = 'ok';
    }).catch(function () { if (EX.key === k) EX.state = 'bad'; }).then(function () { if (EX.key === k) { paintEx(); refreshAllSoon(); } });
  }
  function exItemsFor(pid, name) {
    if (EX.state !== 'ok') return [];
    return EX.data.items.filter(function (it) { return it.pid === pid && (it.student === '' || it.student === name || (it.student.indexOf('○') >= 0 && it.student === maskName(name))) && (!it.teacher || it.teacher === S.teacher); });
  }
  // 공개 예시의 가린 이름('강○완')과 같은 규칙
  function maskName(n) { var a = Array.from(String(n || '').trim()); if (a.length < 2) return a.join(''); if (a.length === 2) return a[0] + '○'; return a[0] + new Array(a.length - 1).join('○') + a[a.length - 1]; }
  function exWhere(it) { return [it.grade ? it.grade + '학년' : '', it.cls ? it.cls + '반' : '', it.num ? it.num + '번' : ''].filter(Boolean).join(' '); }
  function exBasisBox(b) {
    var kids = [];
    if (b.flow && b.flow.length) kids.push(h('div', { class: 'exflow' }, b.flow.map(function (f, i) { return h('span', null, [(i ? '→ ' : '') + f]); })));
    if (b.why) kids.push(h('p', { text: b.why }));
    var from = [b.src, b.page].filter(Boolean).join(' · ');
    if (from) kids.push(h('p', { class: 'muted', text: '출처: ' + from }));
    if (b.fit && b.fit.length) kids.push(h('p', { class: 'muted', text: '잘 맞는 활동: ' + b.fit.join(', ') }));
    kids.push(h('p', { class: 'exfoot', text: '구조는 안내서의 평가 관점을 바탕으로 정리한 것이며 서울대가 제시한 문장 형식은 아닙니다.' }));
    return h('div', { class: 'exbox' }, kids);
  }
  function exAdd(it) {
    var pr = PROG[it.pid]; if (!pr) return;
    pr.reveal();
    var c = pr.find(it);
    if (c) { toast('이미 입력칸이 있어 그 줄로 이동했습니다.'); }
    else { var hid = it.student.indexOf('○') >= 0; pr.add({ grade: it.grade || '', cls: it.cls || '', num: it.num || '', name: hid ? '' : it.student }); saveWriterSoon(); refreshAllSoon(); c = pr.last(); toast(it.student + ' 입력칸을 추가했습니다.' + (hid ? ' 이름은 직접 입력해 주세요.' : '')); }
    if (c) {
      c.el.scrollIntoView({ block: 'center' });
      c.el.classList.add('flash'); setTimeout(function () { c.el.classList.remove('flash'); }, 1600);
      try { c.el.querySelector('textarea').focus({ preventScroll: true }); } catch (e) { /* 포커스를 못 줘도 이동은 된다 */ }
    }
  }
  function exCard(it, basisById) {
    var chk = E.check(it.text || '', { cfg: CFG, selfName: it.student || '', otherNames: [], teacherNames: TEACHERS, acks: {} });
    var c = chk.counts, common = !it.student;
    var detail = h('div', { class: 'exdetail hide' }), openId = null;
    var chips = h('div', { class: 'exchips' }, [h('span', { class: 'muted', text: '근거' })].concat((it.basis || []).map(function (id) {
      var b = basisById[id];
      if (!b) return h('span', { class: 'exchip off', text: id });
      var btn = h('button', { class: 'exchip', type: 'button', 'aria-expanded': 'false', text: b.title || id, onclick: function () {
        var on = openId !== id;
        Array.prototype.forEach.call(chips.querySelectorAll('.exchip'), function (x) { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false'); });
        detail.innerHTML = '';
        if (on) { openId = id; detail.appendChild(exBasisBox(b)); detail.className = 'exdetail'; btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); }
        else { openId = null; detail.className = 'exdetail hide'; }
      } });
      return btn;
    })));
    var kids = [
      h('div', { class: 'exhead' }, [h('b', { text: common ? '프로그램 공통 예시(학생 이름이 자료에 없음)' : it.student }), exWhere(it) ? h('span', { class: 'tag', text: exWhere(it) }) : null, it.posterTitle ? h('span', { class: 'muted', text: '포스터 「' + it.posterTitle + '」' }) : null]),
      h('div', { class: 'extext', text: it.text || '' }),
      h('div', { class: 'exmeta' }, [h('span', { class: 'cnt', text: chk.chars + '자 · ' + chk.bytes + ' byte' }),
        h('span', { class: 'badge ' + (c.error ? 'error' : (c.warn ? 'warn' : 'ok')), text: c.error ? '엔진 점검 오류 ' + c.error : (c.warn ? '엔진 점검 주의 ' + c.warn : '엔진 점검 통과') })]),
    ];
    if ((it.basis || []).length) { kids.push(chips); kids.push(detail); }
    if ((it.facts || []).length) kids.push(h('details', { class: 'hint' }, [h('summary', { text: '포스터에서 확인한 내용 ' + it.facts.length + '건' }), h('ul', null, it.facts.map(function (f) { return h('li', { text: f }); }))]));
    if (it.note) kids.push(h('div', { class: 'muted exnote', text: it.note }));
    if ((it.src || []).length) kids.push(h('div', { class: 'muted exsrc', text: '자료 파일: ' + it.src.join(', ') }));
    if (!common) kids.push(h('div', { class: 'tools' }, [h('button', { class: 'btn sm pri', type: 'button', text: '이 학생 입력칸 추가', onclick: function () { exAdd(it); } })]));
    return h('div', { class: 'excard' }, kids);
  }
  function paintEx(sync) {
    if (!exHost || (!sync && !exHost.isConnected)) return;
    exHost.innerHTML = '';
    if (!EXENC) return;
    if (EX.state === 'none') { exHost.appendChild(h('div', { class: 'exmini', text: '학생별 참고 예시는 안내 메시지의 링크로 열면 볼 수 있습니다.' })); return; }
    if (EX.state === 'wait') { exHost.appendChild(h('div', { class: 'exmini', text: '학생별 참고 예시를 여는 중입니다…' })); return; }
    if (EX.state === 'bad') { exHost.appendChild(h('div', { class: 'exmini bad', text: '예시를 열 수 없습니다. 안내 메시지의 링크로 다시 열어 주세요.' })); return; }
    var progs = progsOf(S.teacher), basisById = {};
    (EX.data.basis || []).forEach(function (b) { basisById[b.id] = b; });
    var mine = EX.data.items.filter(function (it) { return (!it.teacher || it.teacher === S.teacher) && progs.some(function (p) { return p.id === it.pid; }); });
    var body = h('div', { class: 'exbody' });
    if (!mine.length) body.appendChild(h('p', { class: 'muted', text: '이 선생님께 해당하는 학생별 예시가 없습니다.' }));
    progs.forEach(function (p) {
      var its = mine.filter(function (it) { return it.pid === p.id; });
      if (!its.length) return;
      body.appendChild(h('h4', { text: p.title + ' · ' + its.length + (its.every(function (x) { return !x.student; }) ? '건' : '명') }));
      its.forEach(function (it) { body.appendChild(exCard(it, basisById)); });
    });
    body.className = 'exbody' + (exOpen ? '' : ' hide');
    var tg = h('button', { class: 'btn sm', type: 'button', 'aria-expanded': exOpen ? 'true' : 'false', text: exOpen ? '접기' : '펼치기', onclick: function () {
      exOpen = !exOpen; body.className = 'exbody' + (exOpen ? '' : ' hide'); tg.textContent = exOpen ? '접기' : '펼치기'; tg.setAttribute('aria-expanded', exOpen ? 'true' : 'false');
    } });
    exHost.appendChild(h('section', { class: 'card expanel' }, [
      h('div', { class: 'exhd' }, [h('h2', { text: '학생별 참고 예시 · 서울대 학종 안내서 평가 관점 기반' }), tg]),
      h('div', { class: 'exwarn', role: 'note', text: '참고용 예시입니다. 기재요령 19쪽에 따라 인공지능이 만든 글은 그대로 입력할 수 없습니다. 선생님이 직접 관찰한 내용으로 고쳐 써 주세요.' }),
      body,
    ]));
  }

  // ------------------------------------------------------------ 화면: 작성
  function viewWrite() {
    var root = h('div');
    root.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '1. 선생님 성함을 눌러 주세요' }),
      h('p', { class: 'muted', text: '성함을 누르면 운영계획서에 적힌 담당 프로그램이 나타납니다. 입력하는 내용은 이 컴퓨터에 임시 저장되고' + (syncReady() ? ', 담당자의 구글 시트로 자동 전송됩니다(사이트에는 공개되지 않음, 아래 표시줄 참고).' : '. 다 쓰면 아래 제출하기를 눌러 주세요.') }),
      h('div', { class: 'chips' }, TEACHERS.map(function (t) {
        return h('button', { class: 'chip' + (S.teacher === t ? ' on' : ''), onclick: function () { S.teacher = t; save('teacher', t); render(); } },
          [t, h('small', { text: progsOf(t).map(function (p) { return p.title; }).join(' · ') })]);
      })),
    ]));
    if (!S.teacher) return root;
    loadWriter(S.teacher);
    bandEl = h('div', { class: 'band hide', role: 'status' }); root.appendChild(bandEl);
    var cols = h('div', { class: 'cols' }), mainCol = h('div');
    mainCol.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: '2. 참여 학생과 문구를 입력해 주세요' }),
      h('p', { class: 'muted', text: S.teacher + ' 선생님께서 지도하신 프로그램입니다. 문구를 쓰는 동안 기재요령에 어긋나는 표현이 바로 표시됩니다. 표시된 줄을 누르면 해당 위치가 선택됩니다.' }),
      h('div', { class: 'note', text: '문구는 "' + E.head(CFG) + '에 참가하여 …함." 형식으로 시작합니다. 학생을 추가하면 머리말이 자동으로 들어갑니다.' }),
      h('div', { class: 'tools' }, [h('button', { class: 'btn sm ghost danger', text: '이 컴퓨터에 저장된 내 입력 지우기', onclick: function () {
        if (confirm('제출 파일을 이미 보냈거나 더 쓰지 않을 때만 지우세요. 이 컴퓨터에 저장된 ' + S.teacher + ' 선생님의 입력을 지울까요?')) { clearTimeout(saveTimer); saveTimer = null; drop('w:' + S.teacher); W = null; render(); }
      } })]),
    ]));
    exLoad(); exHost = h('div', { class: 'exhost' }); mainCol.appendChild(exHost); paintEx(true);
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
    PROG[p.id] = {
      find: function (it) {
        return my.filter(function (c) { return c.en.name === it.student && (!(it.grade && it.cls && it.num && c.en.grade && c.en.cls && c.en.num) || sidOf(c.en) === sidOf(it)); })[0] || null;
      },
      add: function (data) { add(data, true); },
      last: function () { return my[my.length - 1] || null; },
      reveal: function () { if (pd.none) { pd.none = false; none.checked = false; body.style.display = ''; } },
    };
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
    var finds = h('ul', { class: 'finds' }), okBox = h('div'), simwarn = h('div', { class: 'simwarn hide', role: 'alert' });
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
      // 그 학생의 참고 예시와 너무 비슷하면 경고(오류 아님, 제출 가능)
      var near = false;
      if (EX.state === 'ok' && !headOnly(text)) {
        exItemsFor(p.id, en.name).forEach(function (it) { if (!near && E.similarity(effText(text), it.text || '', CFG) >= CFG.simThreshold) near = true; });
      }
      simwarn.textContent = near ? '예시 문구와 매우 비슷합니다. 직접 관찰한 내용으로 고쳐 주세요(기재요령 19쪽).' : '';
      simwarn.className = 'simwarn' + (near ? '' : ' hide');
    }
    var el = h('div', { class: 'entry' }, [
      h('div', { class: 'idrow' }, [no, gradeSel, clsIn, h('span', { class: 'unit', text: '반' }), numIn, h('span', { class: 'unit', text: '번' }), nameIn, idwarn, badge,
        h('button', { class: 'btn sm ghost danger', text: '삭제', onclick: function () { if (!effText(en.text).trim() || confirm((en.name || '이 학생') + ' 문구를 삭제할까요?')) onRemove(); } })]),
      h('div', { class: 'ta-wrap' }, [bd, ta]),
      h('div', { class: 'meter' }, [h('div', { class: 'bar' }, [bar, rec]), cnt]),
      finds, okBox, simwarn,
    ]);
    return {
      el: el, en: en, grow: grow, refresh: refresh, focus: function () { (en.grade ? ta : gradeSel).focus(); },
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
  // 제출 상태 띠: 제출 뒤 고친 내용이 있으면 다시 제출하라고 알린다
  function updateBand() {
    if (!bandEl) return;
    if (W && W.final && W.subAt) { bandEl.className = 'band ok'; bandEl.textContent = '제출 완료 · ' + fmtTime(W.subAt); }
    else if (W && W.subAt) { bandEl.className = 'band warn'; bandEl.textContent = '제출 후 고친 내용이 있습니다 — 다시 제출해 주세요'; }
    else { bandEl.className = 'band hide'; bandEl.textContent = ''; }
  }
  function setGo() {
    var b = SY.goBtn; if (!b || !W) return;
    b.disabled = SY.busy;
    b.className = 'go' + (W.final && W.subAt ? ' done' : (W.subAt ? ' again' : ''));
    b.textContent = SY.busy ? '제출하는 중…' : (W.final && W.subAt ? '제출 완료 ✓' : (W.subAt ? '다시 제출하기' : '제출하기'));
  }
  function updateDock() {
    updateBand(); setGo();
    if (!dockSum) return;
    var s = writerSummary(), fix = s.error + s.idErr;
    dockSum.innerHTML = '';
    dockSum.appendChild(h('span', { class: 'badge gray', text: '학생 ' + s.students + '명' }));
    dockSum.appendChild(h('span', { class: 'badge ' + (fix ? 'error' : 'ok'), text: '고칠 곳 ' + fix }));
    dockSum.appendChild(h('span', { class: 'badge ' + (s.warn ? 'warn' : 'ok'), text: '확인할 곳 ' + s.warn }));
  }
  function dock() {
    dockSum = h('div', { class: 'sum' });
    var ready = syncReady();
    SY.el = h('span', { class: 'syncst ' + (ready ? (SY.msgCls || '') : ''), text: ready ? (SY.msg || '자동 저장 켜짐') : '입력한 내용은 이 컴퓨터에 자동으로 임시 저장됩니다.' });
    savedLabel = ready ? null : SY.el;
    SY.goBtn = h('button', { class: 'go', text: '제출하기', onclick: submitNow });
    var d = h('div', { class: 'dock' }, [h('div', { class: 'wrap' }, [
      dockSum, SY.el, h('span', { class: 'grow' }),
      h('button', { class: 'btn', text: '엑셀로 받기(보관용)', onclick: saveOwnXlsx }),
      SY.goBtn,
    ])]);
    setGo();
    return d;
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
  // 제출 전에 보여 줄 확인 목록(고칠 곳이 남아 있어도 제출은 할 수 있다)
  function submitProblems() {
    var s = writerSummary(), sub = buildSubmission(), problems = [];
    var emptyProg = sub.programs.filter(function (p) { return !p.none && !p.entries.length; });
    if (emptyProg.length) problems.push('학생이 한 명도 없는 프로그램이 있습니다: ' + emptyProg.map(function (p) { return p.title; }).join(', ') + '. 기재할 학생이 없으면 "학생이 없습니다"에 표시해 주세요.');
    if (s.idErr) problems.push('학년·반·번호·이름을 확인해야 하는 학생이 ' + s.idErr + '명 있습니다.');
    if (s.empty) problems.push('문구가 비어 있는 학생이 ' + s.empty + '명 있습니다.');
    if (s.error) problems.push('고쳐야 할 오류가 ' + s.error + '건 남아 있습니다.');
    if (s.warn) problems.push('확인이 필요한 주의가 ' + s.warn + '건 남아 있습니다. 문제가 없으면 "문제없음"을 눌러 두면 담당자가 다시 묻지 않습니다.');
    return { problems: problems, summary: s };
  }
  // 서버로 제출하지 못할 때의 대안: 제출 파일을 저장해 담당자에게 메신저로 보낸다
  function fileSubmit() {
    flushWriter();
    var sub = buildSubmission();
    sub.final = true;   // 파일로 저장해 보내는 제출본은 완성본
    download('국제화프로젝트_생기부제출_' + W.teacher + '_' + stamp(new Date()) + '.json', JSON.stringify(sub, null, 1), 'application/json');
    toast('제출 파일을 저장했습니다. 내려받은 파일을 ' + CFG.owner + ' 선생님께 메신저로 보내 주세요.');
  }
  function saveOwnXlsx() {
    flushWriter();
    var rows = [];
    progsOf(W.teacher).forEach(function (p) { var pd = W.programs[p.id]; if (pd.none) return; pd.entries.forEach(function (en) { rows.push({ grade: +en.grade || '', cls: +en.cls || '', num: +en.num || '', name: en.name || '', text: effText(en.text).trim() }); }); });
    if (!rows.length) return toast('저장할 학생이 없습니다.');
    rows.sort(function (a, b) { return (a.grade - b.grade) || (a.cls - b.cls) || (a.num - b.num); });
    var bytes = X.buildXlsx(TPL, { owner: W.teacher, period: CFG.period, count: rows.length + '명', note: '지도교사 보관용 사본' }, rows);
    download('국제화프로젝트_문구_' + W.teacher + '_보관용.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast('보관용 엑셀을 저장했습니다. 제출은 제출하기 버튼으로 해 주세요.');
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
  function siteUrl() { return CFG0.siteUrl || ''; }
  function msgInvite() {
    var due = fmtDue();
    var lines = [
      '[' + CFG.projectName + '] 생기부(' + CFG.area + ') 문구 작성 안내',
      '',
      '선생님, 안녕하세요. ' + CFG.dept + ' ' + CFG.owner + '입니다.',
      '6~8월에 지도해 주신 프로젝트에 참여한 1·2학년 학생의 ' + CFG.area + ' 특기사항 문구를 아래 사이트에서 입력해 주세요.',
      '',
      '■ 주소: ' + (siteUrl() || '(사이트 주소)'),
      '① 위 주소를 엽니다. (크롬·엣지·웨일, 설치할 것 없음)',
      '② 선생님 성함을 누르고 학생과 문구를 입력합니다. 엑셀에서 복사해 붙여넣어도 됩니다.',
      '③ 다 쓰면 아래쪽 [제출하기]를 누릅니다.',
      '',
      '· [제출 현황] 탭에서 누가 제출했는지 실시간으로 볼 수 있습니다. (학생 이름과 문구는 보이지 않습니다.)',
      '· 쓰다가 닫아도 같은 컴퓨터, 같은 브라우저에서 다시 열면 이어서 쓸 수 있습니다.',
      '· 제출한 뒤에 고치셨다면 [제출하기]를 한 번 더 눌러 주세요.',
      '· 기재할 학생이 없는 프로그램은 "학생이 없습니다"에 표시하고 제출해 주세요.',
      '',
      '■ 마감: ' + (due || '○월 ○일'),
      '■ 대상: ' + TEACHERS.map(function (t) { return t + '(' + progsOf(t).map(function (p) { return p.title; }).join(', ') + ')'; }).join(' / '),
      '',
      '감사합니다.',
    ];
    return lines.join('\n');
  }
  function msgReminder(missing) {
    var due = fmtDue();
    return missing.map(function (t) {
      return t + ' 선생님, ' + CFG.dept + ' ' + CFG.owner + '입니다. 「' + CFG.projectName + '」 ' + CFG.area + ' 문구(' + progsOf(t).map(function (p) { return p.title; }).join(', ') + ')를 아직 받지 못했습니다.' +
        (siteUrl() ? ' ' + siteUrl() + ' 에서 제출하기를 눌러 주세요.' : '') + (due ? ' 마감은 ' + due + '입니다.' : '') + ' 기재할 학생이 없으면 "학생이 없습니다"에 표시하고 제출해 주시면 됩니다. 감사합니다.';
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
      out.push('▶ ' + t + ' 선생님\n' + CFG.dept + ' ' + CFG.owner + '입니다. 보내 주신 문구 가운데 기재요령 점검에서 아래 항목이 표시되었습니다. 사이트에서 고친 뒤 [제출하기]를 다시 눌러 주시면 됩니다.\n' + items.join('\n'));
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
      h('p', { class: 'muted', text: '마감일과 분량은 사이트의 설정 파일(config.json)에서 정하는 것이 기본입니다. 사이트 대신 파일로 나눠 줘야 할 때만 [배포용 파일 저장]을 쓰세요. 선생님용 파일이 만들어집니다.' }),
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
        h('button', { class: 'btn', text: '선생님께 보낼 안내문', onclick: function () { if (apply()) { render(); showMessage('안내문', msgInvite(), '사이트 주소가 들어 있습니다. 메신저로 보내세요.'); } } }),
      ]),
    ]);
  }
  // 현재 설정을 심은 새 도구 파일을 만든다(원본의 스타일·스크립트를 그대로 옮김)
  function exportCfg() {
    var c = JSON.parse(JSON.stringify(CFG)); c.mode = 'teacher';
    var sc = syncCfg(); if (sc && c.sync) { c.sync.url = sc.url; c.sync.code = sc.code || ''; }
    return c;
  }
  function exportTool() {
    var get = function (id) { return document.getElementById(id).textContent; };
    var js = function (s) { return s.replace(/</g, '\\u003c'); };
    var S1 = '<scr' + 'ipt', S2 = '</scr' + 'ipt>';
    var html = '<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + TITLE + '</title>\n<style id="css">' + get('css') + '</style>\n</head>\n<body>\n<div id="app">' + FALLBACK + '</div>\n' +
      S1 + ' type="application/json" id="cfg">' + js(JSON.stringify(exportCfg())) + S2 + '\n' +
      S1 + ' type="application/json" id="tpl">' + get('tpl') + S2 + '\n' +
      S1 + ' id="engine">' + get('engine') + S2 + '\n' + S1 + ' id="xlsxout">' + get('xlsxout') + S2 + '\n' + S1 + ' id="sync">' + get('sync') + S2 + '\n' + S1 + ' id="appjs">' + get('appjs') + S2 + '\n</body>\n</html>\n';
    download('국제화프로젝트_생기부_입력도구' + (CFG.deadline ? '_마감' + CFG.deadline.slice(5).replace('-', '') : '') + '.html', html, 'text/html;charset=utf-8');
    toast('배포용 파일을 저장했습니다. 이 파일을 안내문과 함께 보내세요.');
  }

  // ------------------------------------------------------------ 화면: 작성 방법
  var ICONS = {
    person: '<svg viewBox="0 0 120 84" aria-hidden="true"><rect x="8" y="14" width="104" height="56" rx="14" class="i-bg"/><circle cx="38" cy="42" r="12" class="i-a"/><path d="M18 64c2-10 10-14 20-14s18 4 20 14z" class="i-a"/><rect x="66" y="30" width="34" height="9" rx="4.5" class="i-b"/><rect x="66" y="46" width="24" height="9" rx="4.5" class="i-c"/><path d="M92 18l8 8-4 1 2 6-4 1-2-6-3 3z" class="i-d"/></svg>',
    sheet: '<svg viewBox="0 0 120 84" aria-hidden="true"><rect x="10" y="10" width="100" height="64" rx="10" class="i-bg"/><rect x="18" y="18" width="84" height="12" rx="4" class="i-a"/><rect x="18" y="36" width="24" height="9" rx="3" class="i-b"/><rect x="46" y="36" width="56" height="9" rx="3" class="i-c"/><rect x="18" y="50" width="24" height="9" rx="3" class="i-b"/><rect x="46" y="50" width="42" height="9" rx="3" class="i-c"/><rect x="18" y="64" width="24" height="5" rx="2.5" class="i-b"/><path d="M96 56l12 6-12 6z" class="i-d"/></svg>',
    send: '<svg viewBox="0 0 120 84" aria-hidden="true"><rect x="10" y="40" width="100" height="32" rx="16" class="i-a"/><text x="60" y="61" text-anchor="middle" class="i-t">제출하기</text><path d="M72 8l30 12-30 12 6-12z" class="i-d"/><path d="M78 20h-20" class="i-line"/></svg>',
  };
  function viewGuide() {
    var root = h('div');
    var steps = [
      ['1', '성함 선택', '맨 위에서 선생님 성함을 누르면 담당 프로그램이 나타납니다.', 'person'],
      ['2', '학생·문구 입력', '학년·반·번호·이름과 문구를 입력합니다. 엑셀에서 복사해 붙여넣어도 됩니다.', 'sheet'],
      ['3', '제출하기', '다 쓰면 아래쪽 제출하기 버튼을 누릅니다. 제출 현황 탭에 바로 나타납니다.', 'send'],
    ];
    root.appendChild(h('section', { class: 'card flow' }, [
      h('h2', { text: '세 단계로 끝납니다' }),
      h('div', { class: 'flow3' }, steps.map(function (s) {
        var ic = h('div', { class: 'ico' }); ic.innerHTML = ICONS[s[3]];   // 고정된 그림 문자열만 넣는다
        return h('div', { class: 'fstep' }, [ic, h('div', { class: 'ft' }, [h('span', { class: 'n', text: s[0] }), h('b', { text: s[1] })]), h('p', { text: s[2] })]);
      })),
    ]));
    var faq = [
      ['쓰던 내용을 이어서 쓸 수 있나요?', '입력한 내용은 이 컴퓨터의 브라우저에 자동으로 임시 저장됩니다. 같은 컴퓨터, 같은 브라우저(크롬·엣지·웨일)에서 이 주소를 다시 열면 이어서 쓸 수 있습니다. 다른 컴퓨터나 다른 브라우저에서는 이어지지 않습니다.'],
      ['제출한 뒤에 고치면 어떻게 되나요?', '내용을 고치면 상태가 작성 중으로 돌아가고 "제출 후 고친 내용이 있습니다" 표시가 나옵니다. 고친 뒤 제출하기를 한 번 더 눌러 주세요. 담당자는 가장 최근 제출본을 씁니다.'],
      ['학생 정보는 안전한가요?', '학생 이름과 문구는 담당자의 구글 시트로 전송되며(사이트에는 공개되지 않음), 담당자 외에는 볼 수 없습니다. 제출 현황 탭에는 학생 수와 점검 건수만 나타나고 이름과 문구는 나타나지 않습니다.'],
      ['엑셀로 받기는 무엇인가요?', '선생님이 보관하시도록 입력한 내용을 엑셀 파일로 내려받는 기능입니다. 제출은 제출하기 버튼으로 하며, 엑셀 파일을 따로 보내실 필요는 없습니다.'],
      ['제출하기가 안 될 때는요?', '인터넷 연결을 확인하고 다시 눌러 주세요. 계속 안 되면 오류 창의 제출 파일 저장으로 파일을 저장해 ' + CFG.owner + ' 선생님께 메신저로 보내 주세요.'],
    ];
    root.appendChild(h('section', { class: 'card' }, [h('h2', { text: '묻고 답하기' })].concat(faq.map(function (q) {
      return h('details', { class: 'faq' }, [h('summary', { text: q[0] }), h('p', { text: q[1] })]);
    }))));
    var rules = h('section', { class: 'card' }, [h('h2', { text: '작성 기준' }), h('p', { class: 'muted', text: '2026학년도 학교생활기록부 기재요령(고등학교)의 책자 쪽 번호와 교무 유의사항, 학생부 입력 양식의 유의 사항을 근거로 했습니다. 이 도구는 문구를 대신 써 주지 않고, 선생님이 쓴 문구가 기준에 맞는지만 확인합니다.' })]);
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
