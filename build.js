// 소스(css·js) + 설정 + 엑셀 템플릿 → 단일 HTML 도구
// usage: node build.js <srcDir> <config.json> <template.json> <out.html> [teacher|admin]
//   teacher(기본): 공개 사이트용 — 작성·제출 현황·작성 방법만.  admin: 담당자용 로컬 파일 — 취합·점검·설정이 더해진다.
'use strict';
const fs = require('fs');
const path = require('path');
const argv = process.argv.slice(2);
const mode = (argv[argv.length - 1] === 'admin' || argv[argv.length - 1] === 'teacher') ? argv.pop() : 'teacher';
const [srcDir, cfgPath, tplPath, ...outs] = argv;
const read = (f) => fs.readFileSync(path.join(srcDir, f), 'utf8');
const esc = (s) => s.replace(/</g, '\\u003c');
const parts = { css: read('app.css'), engine: read('engine.js'), xlsxout: read('xlsxout.js'), sync: read('sync.js'), appjs: read('app.js') };
for (const [k, v] of Object.entries(parts)) {
  // <style> 안에서는 </style, <script> 안에서는 </script 와 <!-- 만 문서를 끊는다
  const bad = k === 'css' ? /<\/style/i.test(v) : (/<\/script/i.test(v) || /<!--/.test(v));
  if (bad) throw new Error(k + ' 안에 HTML 을 끊는 문자열이 있음');
}
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
cfg.mode = mode;
// 관리 암호는 담당자용 로컬 파일에만 넣는다(공개 사이트용에는 절대 넣지 않음)
if (mode === 'admin' && process.env.ADMIN_CODE) cfg.adminCode = process.env.ADMIN_CODE;
const tpl = JSON.parse(fs.readFileSync(tplPath, 'utf8'));
// 학생별 참고 예시(암호문): build.js 옆의 examples.enc.json (환경변수 EX_ENC 로 다른 파일을 가리킬 수 있다). 없으면 심지 않는다.
const exPath = process.env.EX_ENC || path.join(__dirname, 'examples.enc.json');
let exTag = '';
if (fs.existsSync(exPath)) {
  const enc = JSON.parse(fs.readFileSync(exPath, 'utf8'));
  if (!enc || enc.v !== 1 || typeof enc.iv !== 'string' || typeof enc.ct !== 'string') throw new Error('examples.enc.json 형식이 맞지 않습니다');
  exTag = '<script type="application/json" id="ex">' + esc(JSON.stringify(enc)) + '</script>\n';
}
const html = '<!DOCTYPE html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>국제화 교육 프로젝트 생기부 문구 수합 도구</title>\n<style id="css">' + parts.css + '</style>\n</head>\n<body>\n<div id="app"><p style="padding:24px;font:15px sans-serif">화면이 나타나지 않으면 이 파일을 크롬, 엣지, 웨일 브라우저에서 열어 주세요.</p></div>\n' +
  '<script type="application/json" id="cfg">' + esc(JSON.stringify(cfg)) + '</script>\n' +
  '<script type="application/json" id="tpl">' + esc(JSON.stringify(tpl)) + '</script>\n' + exTag +
  '<script id="engine">' + parts.engine + '</script>\n<script id="xlsxout">' + parts.xlsxout + '</script>\n<script id="sync">' + parts.sync + '</script>\n<script id="appjs">' + parts.appjs + '</script>\n</body>\n</html>\n';
for (const o of outs) { fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, html, 'utf8'); }
console.log('built [' + mode + ']' + (exTag ? ' +예시' : '') + ' ' + Buffer.byteLength(html, 'utf8') + ' bytes → ' + outs.length + ' file(s)');
