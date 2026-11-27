// 점검 엔진 시험: 걸려야 할 것이 걸리고, 걸리면 안 되는 것이 안 걸리는지
// usage: node test_engine.js <config.json>
'use strict';
const fs = require('fs');
const E = require('./src/engine.js');
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const H = E.head(cfg);
const ctx = (o) => Object.assign({ cfg, selfName: '홍길동', otherNames: ['홍길동', '김철수', '이영희'], teacherNames: [...new Set(cfg.programs.map((p) => p.teacher))], acks: {} }, o || {});
let pass = 0, fail = 0; const fails = [];
function rulesOf(text, o) { return E.check(text, ctx(o)).findings.map((f) => f.rule); }
function expectHas(name, text, rule, o) { const r = rulesOf(text, o); if (r.includes(rule)) pass++; else { fail++; fails.push(`[미검출] ${name}: ${rule} 기대 / 실제 ${JSON.stringify(r)} :: ${text.slice(0, 90)}`); } }
function expectNot(name, text, rule, o) { const r = rulesOf(text, o); if (!r.includes(rule)) pass++; else { fail++; const f = E.check(text, ctx(o)).findings.filter((x) => x.rule === rule).map((x) => x.match); fails.push(`[오검출] ${name}: ${rule} 가 걸림 (${JSON.stringify(f)}) :: ${text.slice(0, 90)}`); } }
function expectClean(name, text, o) { const fs2 = E.check(text, ctx(o)).findings.filter((f) => f.level !== 'info'); if (!fs2.length) pass++; else { fail++; fails.push(`[깨끗해야 함] ${name}: ${JSON.stringify(fs2.map((f) => f.rule + ':' + f.match))} :: ${text.slice(0, 90)}`); } }
function eq(name, a, b) { if (a === b) pass++; else { fail++; fails.push(`[값 다름] ${name}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); } }

// ---- 깨끗한 문구(걸리면 안 됨)
const good1 = H + '에 참가하여 냉전 시기 추진체 기술이 우주 탐사 기술로 바뀐 과정을 조사하고, 고체 연료와 액체 연료의 연소 반응을 비교하여 추진력과 제어성의 차이를 근거를 들어 설명함. 과학기술의 평화적 활용을 주제로 한 토의에서 상대의 의견을 경청하며 자신의 생각을 논리적으로 제시하였고, 자료를 스스로 찾아 분석하는 태도가 돋보임.';
const good2 = H + '에 참가하여 분쟁 지역의 의료 체계가 무너지는 과정을 사례로 조사하고 국제 사회의 대응을 비교·분석함. 모둠 활동에서 자료 정리를 맡아 통계 자료를 표로 정리하였으며, 의료 불평등을 줄이기 위한 방안을 제안하는 과정에서 보건 분야 진로에 대한 관심이 깊어지는 모습을 보임.';
const good3 = H + '에서 AI를 활용하여 국내외 언론 보도의 핵심 낱말을 분석하고, 보도 관점의 차이를 근거와 함께 발표함. J-ROTC 활동에서 익힌 책임감을 바탕으로 모둠의 일정 관리를 맡아 성실히 수행함.';
expectClean('good1', good1); expectClean('good2', good2); expectClean('good3', good3);
expectClean('1학기 실제 문체', H + '에 참가하여 현대 국제 분쟁의 양상을 분석하고, 첨단 군사기술이 국가 안보와 국제 질서에 미치는 영향을 심층적으로 탐구함. 다양한 자료를 비교·분석하며 국제 정세를 객관적으로 해석하는 탐구 태도를 갖추었으며, 지속적인 관심을 가지고 자기주도적으로 탐구를 확장해 나가는 역량을 보여줌.');

// ---- 걸려야 하는 것
expectHas('유엔', good1 + ' 유엔의 지속가능발전목표를 조사함.', 'ORG');
expectHas('UN 약어', good1 + ' UN 보고 자료를 조사함.', 'ORG');
expectNot('un 소문자 낱말 속', good1.replace('AI', 'AI') + ' fun 활동을 함.', 'ORG');
expectHas('WHO', H + '에 참가하여 WHO 자료를 분석함.', 'ORG');
expectHas('국경없는의사회', H + '에 참가하여 국경없는의사회의 활동을 조사함.', 'ORG');
expectHas('현충원', H + '에 참가하여 대전현충원을 조사함.', 'ORG');
expectHas('국방부(주의)', H + '에 참가하여 국방부 자료를 분석함.', 'ORG_GOV');
expectHas('BBC', H + '에 참가하여 BBC와 CNN의 보도를 비교함.', 'MEDIA');
expectHas('조선일보', H + '에 참가하여 조선일보 기사를 분석함.', 'MEDIA');
expectHas('ChatGPT', H + '에 참가하여 ChatGPT로 자료를 요약함.', 'BRAND');
expectHas('챗GPT', H + '에 참가하여 챗GPT로 자료를 요약함.', 'BRAND');
expectHas('유튜브', H + '에 참가하여 유튜브 영상을 제작함.', 'BRAND');
expectHas('서울대', H + '에 참가하여 서울대 진학을 목표로 탐구함.', 'UNIV');
expectHas('○○대학교', H + '에 참가하여 인천대학교 교수의 자료를 참고함.', 'UNIV');
expectHas('해군사관학교', H + '에 참가하여 해군사관학교 진학을 준비함.', 'UNIV');
expectNot('대학교 일반', H + '에 참가하여 대학교 진학 후 배우고 싶은 분야를 탐색함.', 'UNIV');
expectHas('타 학교명', H + '에 참가하여 난카이대 부속고 학생들과 토의함.', 'UNIV');
expectHas('타 고등학교명', H + '에 참가하여 송산가사상업고등학교 학생들과 교류함.', 'OTHER_SCHOOL');
expectHas('학교명', H + '에 참가하여 송도고 학생으로서 책임감을 보임.', 'SCHOOL');
expectHas('지역 고유 명칭', H + '에 참가하여 송도국제도시의 사례를 조사함.', 'SCHOOL');
expectHas('학교 시설명', H + '에 참가하여 아우름터에서 발표함.', 'SCHOOL');
expectHas('대회', H + '에 참가하여 교내 토론 대회를 준비함.', 'CONTEST');
expectHas('수상', H + '에 참가하여 우수상을 수상함.', 'CONTEST');
expectHas('대상 수상', H + '에 참가하여 대상을 받음.', 'CONTEST');
expectNot('대상으로(일반)', H + '에 참가하여 또래 학생을 대상으로 설문을 실시함.', 'CONTEST');
expectNot('연구 대상', H + '에 참가하여 연구 대상을 정하고 자료를 모음.', 'CONTEST');
expectHas('콘테스트', H + '에 참가하여 영상 콘테스트에 출품함.', 'CONTEST');
expectHas('한마당', H + '에 참가하여 독서토론논술한마당을 준비함.', 'CONTEST');
expectHas('자격증', H + '에 참가하여 컴퓨터활용능력 자격증을 준비함.', 'CERT');
expectHas('토익', H + '에 참가하여 토익 점수를 높임.', 'CERT');
expectHas('모의고사 등급', H + '에 참가하여 모의고사 1등급을 유지함.', 'CERT');
expectHas('소논문', H + '에 참가하여 소논문을 작성함.', 'PAPER');
expectHas('특허', H + '에 참가하여 특허 출원을 준비함.', 'PAPER');
expectHas('논문(주의)', H + '에 참가하여 관련 논문을 읽고 정리함.', 'PAPER_WORD');
expectHas('보고서 제목', H + "에 참가하여 보고서 제목을 정하고 3명이 함께 총 20시간 동안 탐구함.", 'OUTPUT');
expectNot('보고서 일반', H + '에 참가하여 탐구 결과를 보고서로 정리하여 발표함.', 'OUTPUT');
expectHas('해외 탐방', H + '에 참가하여 해외 탐방에서 배운 점을 정리함.', 'ABROAD');
expectHas('상하이 방문', H + '에 참가하여 상하이를 방문하여 교류함.', 'ABROAD_VISIT');
expectNot('해외 언론(일반)', H + '에 참가하여 해외 언론의 보도와 해외 사례를 비교함.', 'ABROAD');
expectNot('국제 교류 온라인', H + '에 참가하여 교류 학교 학생들과 온라인으로 토의함.', 'ABROAD');
expectHas('부모 직업', H + '에 참가하여 군인인 아버지의 영향으로 관심을 가짐.'.replace('군인인 아버지의', '아버지가 군인으로 근무하는'), 'PARENT');
expectHas('장학금', H + '에 참가하여 장학금을 받음.', 'SCHOLAR');
expectHas('학원', H + '에 참가하여 학원에서 배운 내용을 활용함.', 'PRIVATE');
expectNot('대학원', H + '에 참가하여 대학원 과정에서 다루는 주제까지 탐구함.', 'PRIVATE');
expectHas('영문 SDGs', H + '에 참가하여 SDGs 15번 목표를 탐구함.', 'ENGLISH');
expectNot('영문 AI 허용', H + '에 참가하여 AI 기술의 윤리적 쟁점을 탐구함.', 'ENGLISH');
expectNot('영문 PPT 허용', H + '에 참가하여 PPT를 제작하여 발표함.', 'ENGLISH');
expectNot('J-ROTC 허용', H + '에 참가하여 J-ROTC 활동과 연계하여 탐구함.', 'ENGLISH');
expectNot('단위', H + '에 참가하여 사거리 300km 미사일의 궤적을 분석함.', 'ENGLISH');
expectHas('금지 기호 겹낫표', H + '에 참가하여 『전쟁과 평화』를 읽고 토의함.', 'SPECIAL');
expectHas('금지 기호 물결', H + '에 참가하여 3~4회에 걸쳐 토의함.', 'SPECIAL');
expectHas('금지 기호 쌍점', H + '에 참가하여 탐구 주제: 해양 생태계 보전을 조사함.', 'SPECIAL');
expectHas('금지 기호 꺾쇠', H + '에 참가하여 <평화> 캠페인을 기획함.', 'SPECIAL');
expectHas('기호 번호', H + '에 참가하여 ① 자료 조사 ② 발표를 수행함.', 'SYMBOL');
expectHas('기호 앰퍼샌드', H + '에 참가하여 질의 & 응답에 참여함.', 'SYMBOL');
expectHas('줄바꿈', H + '에 참가하여 자료를 조사함.\n또한 발표를 맡음.', 'NEWLINE');
expectHas('한자', H + '에 참가하여 平和의 의미를 탐구함.', 'HANJA');
expectHas('가운뎃점 변형', H + '에 참가하여 비교‧분석함.', 'DOT');
expectNot('가운뎃점 정상', H + '에 참가하여 비교·분석함.', 'DOT');
expectHas('날짜 형식1', '교육과정 연계 국제화 교육 프로젝트(2026.06.01-2026.08.26.)에 참가하여 탐구함.', 'HEAD');
expectHas('날짜 형식2', H + '에 참가하여 2026.9.21 결과 보고회에서 발표함.', 'DATE');
expectHas('날짜 형식3', H + '에 참가하여 2026년 9월 21일 결과 보고회에서 발표함.', 'DATE');
expectHas('기간 표기', H + '에 참가하여 전시(2026.09.28. ~ 2026.10.02.)를 준비함.', 'DATE_RANGE');
expectNot('날짜 정상', H + '에 참가하여 전시(2026.09.28.-2026.10.02.)를 준비함.', 'DATE');
expectHas('머리말 없음', '원헬스 동아리에서 전쟁이 생태계에 미치는 영향을 탐구함.', 'HEAD');
expectHas('종결 다', H + '에 참가하여 자료를 조사했다.', 'ENDING');
expectHas('종결 합니다', H + '에 참가하여 자료를 조사하였습니다.', 'ENDING');
expectNot('종결 함', H + '에 참가하여 자료를 조사함.', 'ENDING');
expectHas('마침표 없음', H + '에 참가하여 자료를 조사함', 'PERIOD');
expectHas('교사 실명', H + '에 참가하여 ' + cfg.programs[1].teacher + ' 선생님의 지도를 받음.', 'NAME');
expectHas('본인 이름', H + '에 참가하여 홍길동 학생은 자료를 조사함.', 'NAME');
expectHas('다른 학생 이름', H + '에 참가하여 김철수와 함께 자료를 조사함.', 'NAME');
expectHas('강사명', H + '에 참가하여 김민수 교수의 특강을 듣고 질문함.', 'LECTURER');
expectNot('강사 일반', H + '에 참가하여 전문가 특강을 듣고 외부 강사 특강에서 질문함.', 'LECTURER');
expectHas('오타 리더쉽', H + '에 참가하여 리더쉽을 발휘함.', 'TYPO');
expectHas('오타 역활', H + '에 참가하여 맡은 역활을 수행함.', 'TYPO');
expectHas('분량 초과', H + '에 참가하여 ' + '자료를 조사하고 분석함. '.repeat(60), 'LEN_OVER');
expectHas('권장 초과', H + '에 참가하여 ' + '자료를 조사하고 분석함. '.repeat(28), 'LEN_REC');
expectHas('미입력', '', 'EMPTY');
expectHas('기관명 후보', H + '에 참가하여 평화나눔재단의 자료를 조사함.', 'ORG_LIKE');
expectNot('교육청 허용', H + '에 참가하여 인천광역시교육청 자료를 참고함.', 'ORG_LIKE');
expectNot('국제기구 일반', H + '에 참가하여 국제기구와 국제 구호 단체의 역할을 조사함.', 'ORG');

// ---- 오검출 방지(낱말의 일부, 뜻이 다른 같은 꼴)
expectNot('방송도(송도 아님)', H + '에 참가하여 교내 방송도 직접 진행하고 자료 수송도 꼼꼼히 챙김.', 'SCHOOL');
expectHas('인천 송도', H + '에 참가하여 인천 송도 지역의 사례를 조사함.', 'SCHOOL');
expectNot('인천대교', H + '에 참가하여 인천대교와 서강대교의 구조를 비교함.', 'UNIV');
expectNot('고려대장경', H + '에 참가하여 고려대장경의 가치를 조사함.', 'UNIV');
expectHas('고려대(대학)', H + '에 참가하여 고려대 진학을 목표로 함.', 'UNIV');
expectNot('정보처리 능력', H + '에 참가하여 정보처리 능력과 자료 해석 능력을 보임.', 'CERT');
expectNot('게재·등재(일반)', H + '에 참가하여 신문에 게재된 기사를 분석하고 세계유산에 등재된 유적을 조사함.', 'PAPER');
expectNot('출간된 책(일반)', H + '에 참가하여 최근 출간된 도서를 읽고 토의함.', 'PAPER');
expectHas('논문 게재', H + '에 참가하여 작성한 논문을 학술지에 게재함.', 'PAPER');
expectHas('도서 출간', H + '에 참가하여 탐구 내용을 모아 책을 출간함.', 'PAPER');
expectNot('수상(총리)·수상한', H + '에 참가하여 당시 영국 수상의 연설문을 분석하고 수상한 점을 찾아 질문함.', 'CONTEST');
expectHas('상을 수상', H + '에 참가하여 발표 부문에서 상을 수상함.', 'CONTEST');
expectNot('경시하다', H + '에 참가하여 안전을 경시하는 태도의 문제를 지적함.', 'CONTEST');
expectNot('상장 기업', H + '에 참가하여 상장 기업의 방위 산업 비중을 조사함.', 'CONTEST');
expectNot('어울림 한마당', H + '에 참가하여 어울림 한마당 행사에서 체험 부스를 운영함.', 'CONTEST');
expectNot('교과외', H + '에 참가하여 교과외 활동에서도 탐구를 이어 감.', 'PRIVATE');
expectNot('바른 낱말을 오타로 보지 않음', H + '에 참가하여 제안되었던 방안과의 차이가 무엇인지 설명하고 사례를 포함함.', 'TYPO');
{
  const r = E.check(H + '에 참가하여 World Link Media Club 동아리에서 보도 자료를 분석함.', ctx()).findings.filter((f) => f.rule === 'ENGLISH');
  eq('영문 여러 낱말은 한 건으로', r.length === 1 && r[0].match, 'World Link Media Club');
}
eq('시각·구간 표기는 자동으로 고치지 않음', E.autoFixAll(H + '에 참가하여 13:30 회의와 서울~부산 구간 자료를 조사함.', ctx()).text, H + '에 참가하여 13:30 회의와 서울~부산 구간 자료를 조사함.');
eq('마침표 뒤 자동 띄움은 문장 끝에서만', E.autoFixAll(H + '에 참가하여 한.중 교류를 조사함.또한 발표함.', ctx()).text, H + '에 참가하여 한.중 교류를 조사함. 또한 발표함.');

// ---- 글자수(양식 수식과 같은 값)
eq('byte 한글', E.sheetBytes('가나다'), 11);
eq('byte 혼합', E.sheetBytes('AI 활용'), 2 + 1 + 6 + 2);
eq('byte 빈값', E.sheetBytes(''), 0);

// ---- 자동 고치기
const messy = '교육과정 연계 국제화 교육 프로젝트(2026.6.1~2026.8.26)에 참가하여  『전쟁』 자료를 조사함 .또한 리더쉽을 보임';
const fixed = E.autoFixAll(messy, ctx());
eq('자동 고치기 결과', fixed.text, H + "에 참가하여 '전쟁' 자료를 조사함. 또한 리더십을 보임.");
const again = E.check(fixed.text, ctx()).findings.filter((f) => f.fix && f.fix.safe);
eq('고친 뒤 남은 기계적 수정', again.length, 0);

// ---- 닮은 정도
const a = H + '에 참가하여 분쟁 지역의 의료 체계가 무너지는 과정을 조사하고 국제 사회의 대응을 비교함.';
const b = H + '에 참가하여 분쟁 지역의 의료 체계가 무너지는 과정을 조사하고 국제 사회의 대응을 비교·분석함.';
const c = H + '에 참가하여 이차함수로 발사체의 궤적을 분석하고 각도에 따른 변화를 설명함.';
eq('닮음 높음', E.similarity(a, b, cfg) > 0.8, true);
eq('닮음 낮음', E.similarity(a, c, cfg) < 0.3, true);
eq('같은 글', E.similarity(a, a, cfg), 1);

// ---- 확인함 처리
const t1 = H + '에 참가하여 국방부 자료를 분석함.';
const r1 = E.check(t1, ctx());
const k = r1.findings.find((f) => f.rule === 'ORG_GOV').key;
const r2 = E.check(t1, ctx({ acks: { [k]: 1 } }));
eq('확인함 반영', r2.counts.warn, r1.counts.warn - 1);
eq('확인함 건수', r2.counts.acked, 1);

// ================= 독립 검토·예문 시험에서 나온 사례 =================
const P = H + '에 참가하여 ';
// 넘길 수 없는 오류가 다른 지적에 가려지지 않는다
{
  const r = E.check(P + '아버지가 「군인」으로 근무하는 모습을 보고 관심을 가짐.', ctx());
  eq('가려지지 않는 금지 기호', r.findings.filter((f) => f.rule === 'SPECIAL').length, 2);
  const acks = {}; r.findings.forEach((f) => { if (f.ackable) acks[f.key] = 1; });
  eq('모두 넘겨도 금지 기호 오류는 남음', E.check(P + '아버지가 「군인」으로 근무하는 모습을 보고 관심을 가짐.', ctx({ acks })).counts.error, 2);
}
// 부모·친인척
for (const s of ['조모임을 주도적으로 운영함.', '이모티콘을 활용한 캠페인을 운영함.', '이산가족 상봉 사업의 의미를 탐구함.', '전쟁으로 가족을 잃은 아이들을 치료하는 의사의 수기를 읽음.', '부모님과 상의하여 희망 직업을 구체화함.', '가족 간의 의사소통 방식을 조사함.', '이모티콘의 대표 사례를 분석함.']) {
  expectNot('부모 직업 아님: ' + s.slice(0, 10), P + s, 'PARENT'); expectNot('부모 직업 아님(주의): ' + s.slice(0, 10), P + s, 'PARENT_HINT');
}
expectHas('어머니가 약사', P + '어머니가 약사이신 영향으로 보건 분야에 관심을 가짐.', 'PARENT');
expectHas('군인인 아버지', P + '군인인 아버지의 영향으로 안보에 관심을 가짐.', 'PARENT');
// 해외
expectNot('기사 속 방문 1', P + '미국을 방문한 우크라이나 대통령의 연설을 분석함.', 'ABROAD_VISIT');
expectNot('기사 속 방문 2', P + '중국 방문 일정을 다룬 기사를 비교함.', 'ABROAD_VISIT');
expectNot('기사 속 방문 3', P + '우크라이나 대통령이 중국을 방문한 배경을 분석함.', 'ABROAD_VISIT');
expectNot('유학 사상', P + '동양 유학 사상의 평화관을 탐구함.', 'ABROAD_VISIT');
expectNot('해외 현장 취재', P + '해외 현장 취재 영상을 분석함.', 'ABROAD');
expectHas('베트남 봉사', P + '베트남 봉사에서 느낀 점을 발표함.', 'ABROAD');
expectHas('싱가포르 연수', P + '싱가포르 연수에서 배운 내용을 소개함.', 'ABROAD');
expectHas('영국 방문', P + '영국을 방문하여 박물관을 둘러봄.', 'ABROAD_VISIT');
expectHas('출국', P + '방학 중 출국하여 난민 구호 현장을 둘러봄.', 'ABROAD');
expectHas('교류 학교 방문', P + '교류 학교를 직접 방문하여 학생들과 토론함.', 'ABROAD');
// 뜻이 다른 같은 꼴
expectNot('이코노미스트(직업)', P + '국제 이코노미스트를 꿈꾸며 무역 분쟁을 분석함.', 'MEDIA');
expectHas('이코노미스트지', P + '이코노미스트지의 기사를 분석함.', 'MEDIA');
expectNot('한국경제(일반)', P + '한국경제가 수출에 의존하는 구조를 분석함.', 'MEDIA');
expectNot('한겨레(일반)', P + '남북이 한겨레라는 인식을 바탕으로 토의함.', 'MEDIA');
expectNot('카카오 농장', P + '카카오 농장의 아동 노동 문제를 조사함.', 'BRAND');
expectHas('카카오(기업)', P + '카카오 계정으로 설문을 공유함.', 'BRAND');
expectNot('노벨평화상 수상자', P + '노벨평화상 수상자의 연설을 분석함.', 'CONTEST');
expectNot('금상첨화', P + '금상첨화로 발표 자료의 완성도를 높임.', 'CONTEST');
expectNot('특별상황', P + '전시와 같은 특별상황에서의 의료 체계를 조사함.', 'CONTEST');
expectHas('금메달', P + '발표 부문에서 금메달을 받음.', 'CONTEST');
expectNot('1등급 발암물질', P + '열화우라늄이 1등급 발암물질로 분류된 까닭을 조사함.', 'CERT');
expectNot('도쿄대공습', P + '도쿄대공습의 피해를 조사함.', 'UNIV');
expectNot('테슬라(단위)', P + '1.5테슬라의 자기장이 인체에 미치는 영향을 조사함.', 'BRAND');
expectHas('테슬라(기업)', P + '테슬라의 전기차 전략을 조사함.', 'BRAND');
expectNot('클로드 섀넌', P + '클로드 섀넌의 정보 이론을 조사함.', 'BRAND');
expectNot('환경부하', P + '전쟁이 남기는 환경부하와 환경부담을 조사함.', 'ORG_GOV');
expectNot('통일부터', P + '통일부터 평화까지의 과정을 토의함.', 'ORG_GOV');
expectHas('통일부(기관)', P + '통일부의 자료를 분석함.', 'ORG_GOV');
expectNot('세계 1위 수출국', P + '세계 1위 수출국의 무역 구조를 분석함.', 'RANK');
expectNot('보안 인증서', P + '보안 인증서의 원리를 탐구함.', 'CERT');
expectHas('독서 인증서', P + '독서 인증서를 받음.', 'CERT');
expectHas('IELTS', P + 'IELTS 점수를 높이기 위해 노력함.', 'CERT');
for (const s of ['지구과학관점에서 자원 분쟁을 분석함.', '생명과학관련 자료를 조사함.', '사회복지관련 정책을 비교함.']) expectNot('끝말 뒤에 낱말이 이어짐: ' + s.slice(0, 6), P + s, 'ORG_LIKE');
expectNot('교육부 소속기관', P + '국사편찬위원회 자료를 활용함.', 'ORG_LIKE');
// 띄어쓰기·대소문자 변형
expectHas('국경 없는의사회', P + '국경 없는의사회의 활동을 조사함.', 'ORG');
expectHas('세계 보건 기구', P + '세계 보건 기구의 발표를 분석함.', 'ORG');
expectHas('Unicef', P + 'Unicef 자료를 분석함.', 'ORG');
expectHas('육군 사관학교', P + '육군 사관학교 진학을 준비함.', 'UNIV');
expectHas('숙명여대', P + '숙명여대 진학을 희망함.', 'UNIV');
// 강사명
expectNot('예비역 장교 강연', P + '예비역 장교 강연을 듣고 질문함.', 'LECTURER');
expectNot('화학 교사의 지도', P + '화학 교사의 지도를 받아 실험을 설계함.', 'LECTURER');
expectNot('정치학 교수의 특강', P + '정치학 교수의 특강을 듣고 질문함.', 'LECTURER');
expectHas('작가와의 만남', P + '김영하 작가와의 만남에서 질문을 함.', 'LECTURER');
expectHas('박사님이 들려주신', P + '최영수 박사님이 들려주신 이야기를 정리함.', 'LECTURER');
// 영문·날짜·종결·기호
for (const s of ['pH 변화를 측정함.', 'DNA 분석 기술을 조사함.', '3D 모형과 CO2 배출량을 비교함.', '20km 구간과 1.5°C 상승의 영향을 조사함.']) expectNot('영문 허용: ' + s.slice(0, 8), P + s, 'ENGLISH');
expectNot('역사 속 날짜', P + '1945년 8월 6일의 피해를 조사함.', 'DATE');
eq('역사 속 날짜는 자동으로 바꾸지 않음', E.autoFixAll(P + '1945년 8월 6일의 피해를 조사함.', ctx()).text, P + '1945년 8월 6일의 피해를 조사함.');
expectHas('마침표 없는 평서형', P + '평화의 의미를 깊이 성찰했다', 'ENDING');
expectHas('연결 어미로 끝남', P + '평화의 의미를 성찰하였으며.', 'ENDING');
expectNot('따옴표 속 인용문', P + "'평화는 선택이 아니다.'라는 문장을 인용하여 발표함.", 'ENDING');
expectHas('우수 모둠 선정', P + '발표회에서 우수 모둠으로 선정되어 칭찬을 받음.', 'SELECTED');
expectHas('낱자', P + '자료를 조사함ㅎㅎ', 'SYMBOL');
expectHas('가운뎃점 ㆍ', P + '인간ㆍ동물ㆍ환경의 관계를 조사함.', 'DOT');
expectNot('활동 시간(허용)', P + '총 8시간 동안 캠페인 활동에 참여함.', 'OUTPUT');
expectNot('기사 속 인원', P + '병사 2명이 함께 구조된 사례를 조사함.', 'OUTPUT');
// 머리말 자동 수정은 표기만 다를 때만
{
  const a1 = '교육과정 연계 국제화 교육 프로젝트 활동(2026.06.01.-2026.08.26.)에 참가하여 자료를 조사함.';
  eq('머리말: 활동명 뒤 다른 말이 있으면 그대로 둠', E.autoFixAll(a1, ctx()).text, a1);
  const a2 = '교육과정 연계 국제화 교육 프로젝트(2026.09.01.-2026.11.20.)에 참가하여 자료를 조사함.';
  eq('머리말: 기간이 다르면 바꾸지 않음', E.autoFixAll(a2, ctx()).text, a2);
  expectHas('머리말: 기간이 다르면 알림', a2, 'HEAD');
  expectNot('머리말: 횟수 덧붙임 허용', '교육과정 연계 국제화 교육 프로젝트(2026.06.01.-2026.08.26./10회)에 참가하여 자료를 조사함.', 'HEAD');
}
// 문제없음은 자리마다 따로, 학교·대회는 넘길 수 없음
{
  const t = P + '카카오 계정으로 설문을 받고 카카오 메신저로 결과를 공유함.';
  const r = E.check(t, ctx());
  const bs = r.findings.filter((f) => f.rule === 'BRAND');
  eq('같은 낱말 두 곳', bs.length, 2);
  const r2 = E.check(t, ctx({ acks: { [bs[0].key]: 1 } }));
  eq('첫 자리만 넘김', r2.findings.filter((f) => f.rule === 'BRAND' && f.acked).length, 1);
  eq('둘째 자리는 그대로 오류', r2.counts.error, r.counts.error - 1);
  const r3 = E.check(P + '송도고 학생으로서 교내 토론 대회를 준비함.', ctx());
  eq('학교·대회는 넘길 수 없음', r3.findings.filter((f) => (f.rule === 'SCHOOL' || f.match === '대회') && f.ackable).length, 0);
}
// 감싼 괄호는 따옴표로, 크기 비교는 사람 손으로
eq('겹낫표 → 따옴표', E.autoFixAll(P + '「전쟁은 여자의 얼굴을 하지 않았다」를 읽고 토론함.', ctx()).text, P + "'전쟁은 여자의 얼굴을 하지 않았다'를 읽고 토론함.");
eq('크기 비교 기호는 그대로', E.autoFixAll(P + '사망자 수가 1000 < 5000 임을 비교함.', ctx()).text, P + '사망자 수가 1000 < 5000 임을 비교함.');
// 닮은 정도: 한 구절만 다른 문구도 잡는다
{
  const s1 = P + '분쟁 지역의 의료 체계가 무너지는 과정을 사례로 조사하고 국제 사회의 대응을 비교하여 발표함. 모둠에서 자료 정리를 맡아 성실히 수행함.';
  const s2 = P + '분쟁 지역의 의료 체계가 무너지는 과정을 사례로 조사하고 국제 사회의 대응을 비교하여 발표함. 모둠에서 발표 진행을 맡아 침착하게 이끎.';
  eq('한 구절만 다른 문구', E.similarity(s1, s2, cfg) >= cfg.simThreshold, true);
}

console.log(`통과 ${pass} / 실패 ${fail}`);
if (fails.length) console.log(fails.join('\n'));
// 깨끗한 문구의 참고(info) 수준 결과도 보여 준다
for (const [n, t] of [['good1', good1], ['good2', good2], ['good3', good3]]) {
  const r = E.check(t, ctx());
  console.log(n + ': ' + r.bytes + 'byte, ' + r.chars + '자, 결과 ' + JSON.stringify(r.findings.map((f) => f.level + ':' + f.rule + ':' + f.match)));
}
process.exitCode = fail ? 1 : 0;
