// 학생별 참고 예시(examples.json)를 암호화해 공개 저장소에 올릴 수 있는 examples.enc.json 으로 만든다.
// usage: node encrypt_examples.js <examples.json> <keyfile> <out examples.enc.json>
//   keyfile 이 없으면 32바이트 임의 키를 base64url 로 만들어 저장한다(있으면 그 키를 다시 쓴다).
//   평문 examples.json 과 keyfile 은 저장소에 올리지 마세요. 키는 선생님께 보낼 링크의 #k= 뒤에 붙입니다.
'use strict';
const fs = require('fs');
const path = require('path');
const nodeCrypto = require('crypto');
const [inPath, keyPath, outPath] = process.argv.slice(2);
if (!inPath || !keyPath || !outPath) { console.error('usage: node encrypt_examples.js <examples.json> <keyfile> <out examples.enc.json>'); process.exit(2); }
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const examples = JSON.parse(fs.readFileSync(inPath, 'utf8'));
let key, created = false;
if (fs.existsSync(keyPath)) {
  key = Buffer.from(fs.readFileSync(keyPath, 'utf8').trim().replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (key.length !== 32) { console.error('keyfile 이 32바이트 base64url 키가 아닙니다: ' + keyPath); process.exit(1); }
} else {
  key = nodeCrypto.randomBytes(32); created = true;
  fs.mkdirSync(path.dirname(path.resolve(keyPath)), { recursive: true });
  fs.writeFileSync(keyPath, b64u(key), 'utf8');
}
const iv = nodeCrypto.randomBytes(12);
const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key, iv);
const body = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(examples), 'utf8')), cipher.final()]);
const ct = Buffer.concat([body, cipher.getAuthTag()]);   // WebCrypto AES-GCM 은 태그가 암호문 뒤에 붙은 형태
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') }), 'utf8');
console.log((created ? '새 키 파일 만듦: ' : '기존 키 사용: ') + path.basename(keyPath) + ' / 암호화 완료: ' + outPath + ' (' + (examples.items || []).length + '건)');
