// node tools/build.mjs → index.html 한 파일 (인터넷 없이 더블클릭으로도 열림)
import { build } from 'esbuild'; import { readFileSync, writeFileSync } from 'fs';
const r = await build({ entryPoints: ['src/ui.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, legalComments: 'none', charset: 'utf8' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); const h = readFileSync('src/index.html', 'utf8').replace(/brand\/((?:mini|robo)[\w-]+\.png)/g, (_, f) => 'data:image/png;base64,' + readFileSync('brand/' + f).toString('base64')).split('/*APP*/');
writeFileSync('index.html', h[0] + '\n/* Blockly (Apache-2.0, Google) · three.js (MIT) 포함 — LICENSES.md */\n' + js + h[1]); console.log('index.html', (js.length / 1e6).toFixed(2) + ' MB');
