# 국제화 교육 프로젝트 생기부 문구 수합 도구

창의국제홍보부의 교육과정 연계 국제화 교육 프로젝트(2026학년도 2학기) 학생부 진로활동 특기사항 문구를 **지도교사가 입력·제출하고, 담당자가 모아 점검한 뒤 학생부 입력 양식 엑셀로 내보내는** 도구입니다. 서버 없이 브라우저에서 동작하며, 문구를 대신 써 주지 않고 쓴 문구가 기재요령에 맞는지만 확인합니다.

## 구성

- **공개 사이트 = 선생님 전용**: https://songdocomputerpark-lang.github.io/saenggibu-collector/ 
  탭은 `① 문구 작성·제출`, `② 제출 현황`(실시간), `③ 작성 방법` 세 개뿐입니다. 담당자 기능은 사이트에 없습니다.
- **담당자용 = 로컬 파일**: 같은 소스를 `admin` 모드로 빌드한 `담당자용_수합도구.html`을 담당자 PC에서만 씁니다(취합·점검, 설정, 안내문, 최종 엑셀, 개인 키). 저장소나 사이트에 올리지 않습니다.
- 서버는 구글 Apps Script 웹 앱(`apps_script/Code.gs`) 하나입니다. 암호문과 학생 정보가 없는 제출 현황(meta)만 저장합니다. 주소는 `config.json`의 `sync.url`에 있습니다.

## 동작

1. 선생님이 성함을 누르고 학생·문구를 입력합니다. 이 브라우저에 자동 임시 저장되고, 바뀐 뒤 5초에 암호화되어 서버에 `작성 중`으로 자동 저장됩니다.
2. `제출하기` 한 번으로 제출됩니다. 제출 뒤 고치면 `작성 중`으로 돌아가며 다시 제출합니다. 서버에 연결이 안 되면 `제출 파일 저장`으로 파일을 보내는 대안을 안내합니다.
3. `제출 현황` 탭은 보이는 동안 10초마다 갱신되며 제출 완료·작성 중·미제출, 프로그램별 학생 수, 점검 건수만 보여 줍니다(학생 이름·문구 없음).
4. 담당자는 담당자용 파일에서 개인 키로 암호문을 풀어 점검하고 최종 엑셀을 만듭니다.

서버 설치 방법과 담당자 절차는 담당자 폴더의 `읽어보기(담당자용).txt`에 있습니다.

## 개인정보 처리 방식

- 학생 정보는 선생님의 **브라우저에서 암호화한 뒤** 전송됩니다. 임의의 AES-GCM 256 키로 제출본을 암호화하고, 그 키를 담당자의 RSA-OAEP(2048, SHA-256) **공개 키**로 감쌉니다.
- 구글 시트에는 **암호문만** 저장됩니다. 풀 수 있는 것은 담당자 PC에 있는 **개인 키 파일**뿐이며, 개인 키는 서버에도, 이 저장소에도 없습니다.
- 공개 키는 `config.json`의 `sync.pub`에 들어 있습니다(공개돼도 안전합니다). 개인 키 파일(`*개인키*.json`)은 절대 저장소에 올리거나 다른 사람에게 보내지 마세요(`.gitignore`로 막아 두었습니다).
- 개인 키를 잃어버리면 시트의 내용은 풀 수 없습니다. 키를 새로 만들어 `config.json`의 공개 키를 바꾸고, 선생님들이 다시 전송해야 합니다.
- 학교의 개인정보 처리 지침에 맞는지는 담당자가 먼저 확인해 주세요. 수합이 끝나면 시트의 `data` 탭을 지우거나 스프레드시트를 삭제하는 것을 권합니다.
- 도구가 하는 네트워크 호출은 `sync.url`로 보내는 요청 하나뿐입니다. 제출 현황에는 학생 이름·문구가 들어 있지 않습니다.
- 입력 중인 내용과 불러온 개인 키는 그 브라우저에만 저장됩니다. 여럿이 쓰는 컴퓨터에서는 작업을 마친 뒤 도구의 지우기 단추(내 입력 지우기, 개인 키 지우기)로 지워 주세요.

## 학생별 참고 예시

쓰기 막막한 선생님께 학생별 참고 예시를 보여 줍니다(서울대 학종 안내서의 평가 관점을 바탕으로 정리한 구조). 공개본은 학생 이름을 `강○완`처럼 가린 묶음(`examples.enc.json`, 열쇠는 `config.json`의 `exKey`)이라 링크 없이 누구나 볼 수 있습니다. 이름이 든 원본(`examples.json`)은 저장소에 올리지 않습니다. 예시는 읽기 전용이며 복사 단추가 없고, 입력한 문구가 그 학생 예시와 매우 비슷하면 경고가 표시됩니다.

갱신 순서:

1. 로컬의 `examples.json`을 고칩니다(저장소에 올리지 않음).
2. `node encrypt_examples.js examples.json <열쇠 파일> examples.enc.json` (열쇠 파일이 없으면 새로 만들고, 있으면 같은 열쇠를 씁니다).
3. `examples.enc.json`만 커밋·push합니다. `examples.json`, `students.json`, `*공유 금지*`, `*.key`는 `.gitignore`로 막혀 있습니다.

## 고치는 법

`config.json`(프로그램, 지도교사, 마감, 분량 등)이나 `src/` 아래 파일을 고쳐 `main`에 올리면 GitHub Actions가 자동으로 시험하고, 도구를 빌드해 GitHub Pages로 배포합니다(`.github/workflows/pages.yml`). 저장소 설정의 `Pages > Source`는 `GitHub Actions`로 두어야 합니다.

| 파일 | 내용 |
| --- | --- |
| `config.json` | 프로그램·지도교사 명단, 분량 기준, 허용 영문, 사이트 주소, 서버 주소·공개 키 |
| `src/engine.js` | 문구 점검 엔진 |
| `src/xlsxout.js` | 학생부 입력 양식 엑셀 생성 |
| `src/sync.js` | 실시간 수합 암호화(seal/open) |
| `src/app.js`, `src/app.css` | 화면(`teacher`/`admin` 모드로 갈림) |
| `tpl/template.json` | 엑셀 양식 틀 |
| `apps_script/Code.gs` | 구글 Apps Script 웹 앱(암호문 저장·조회) |
| `encrypt_examples.js` | 학생별 참고 예시(`examples.json`)를 암호화해 `examples.enc.json`으로 만드는 도구 |
| `examples.enc.json` | 암호화된 학생별 참고 예시(있으면 빌드 때 사이트에 심어짐). 평문·키는 저장소에 없음 |
| `test_engine.js`, `test_sync.js`, `test_examples.js`, `test_gs.js` | 점검 엔진·암호화·예시 암호화·서버 코드 시험 |

## 로컬 빌드

Node.js 20 이상이 필요합니다.

```
node test_engine.js config.json
node test_sync.js
node test_examples.js
node test_gs.js
node build.js src config.json tpl/template.json dist/index.html teacher   # 공개 사이트용
node build.js src config.json tpl/template.json dist/admin.html admin      # 담당자용(올리지 말 것)
```

`dist/`는 저장소에 올라가지 않습니다. 공개 사이트는 `teacher`로만 배포됩니다.
