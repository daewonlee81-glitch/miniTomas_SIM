// node tools/build.mjs → index.html 한 파일 (인터넷 없이 더블클릭으로도 열림)
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'fs'; import { createHash } from 'crypto';
const r = await build({ entryPoints: ['src/ui.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, legalComments: 'none', charset: 'utf8' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); const h = readFileSync('src/index.html', 'utf8').replace(/brand\/((?:mini|robo)[\w-]+\.png)/g, (_, f) => 'data:image/png;base64,' + readFileSync('brand/' + f).toString('base64')).split('/*APP*/');
const code = '\n/* Blockly (Apache-2.0, Google) · three.js (MIT) 포함 — LICENSES.md */\n' + js;
// 보안 정책: 이 파일에 든 스크립트만 실행(해시가 맞아야 함), 바깥 사이트와 통신 금지
const csp = `default-src 'none'; script-src 'sha256-${createHash('sha256').update(code).digest('base64')}'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'`;
writeFileSync('index.html', h[0].replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}">`) + code + h[1]); console.log('index.html', (js.length / 1e6).toFixed(2) + ' MB');
